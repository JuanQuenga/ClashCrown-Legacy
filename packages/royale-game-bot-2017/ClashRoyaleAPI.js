"use strict";
var util = require('util');
const EventEmitter = require('events').EventEmitter;
var net = require('net');
var fs = require('fs');
var milliseconds = new Date().getTime();
var disconnections = 0;
var logStdout = process.stdout;
var path = require('path');
var jsome = require('jsome');
var options = require('./util/usage').options;
var Long = require("long");
var ByteBuffer = require("./util/bytebuffer-sc");
var PacketReceiver = require('./lib/packetreceiver');
var ClientCrypto = require('./lib/client/crypto');
var ServerCrypto = require('./lib/server/crypto');
var Definitions = require('./lib/definitions');
var EMsg = require('./enums/emsg');
let queue = {};
var settings = require('./settings.json');
var jsonData = require('./data.json');
var drafts = {};
require('console-stamp')(console, {
    pattern: settings.consoleDateTimeFormat,
    label: false
});
var savedPath = './saved.json';
var guildsPath = './guilds.json';
let savedJson = JSON.parse(fs.readFileSync(savedPath, 'utf8'));
let guildsJson = JSON.parse(fs.readFileSync(guildsPath, 'utf8'));
var definitions = new Definitions(options);
var counter = 0;
var index = 0;
var bot = {};

if (options.debug1) {
    var wr = new ByteBuffer(0);
    definitions.encode_field(wr, 'RRSINT32', null, 17, -1);
    wr.printDebug();
    return;
} else if (options.debug2) {

    return;
} else if (options.debug3) {

}

function getMember(string, message) {
    if (!string) return null;
    let givenUser = string.replace(/<!@|<@!|<@|>/g, "");
    if (isNaN(parseInt(givenUser))) {
        let username = givenUser.slice(0, givenUser.length - 5);
        let disc = givenUser.slice(givenUser.length - 4, givenUser.length);
        let member = message.guild.members.find(val => val.user.username === username && val.user.discriminator === disc);
        if (!member) {
            return null;
        } else {
            return member;
        }
    } else {
        let member = message.guild.members.find(val => val.user.id === givenUser);
        if (!member) {
            return null;
        } else {
            return member;
        }
    }
    return null;
}
function updateJsonSync(filePath, json) {
    fs.writeFileSync(filePath, JSON.stringify(json, null, "\t"), 'utf8');
}
function checkTag(tag) {
    for (var i = 0; i < tag.length; i++) {
        if (!jsonData.valid_characters.includes(tag[i])) return false;
    }
    return true;
}

var server = new net.Socket();
bot.server = server;
var pingInterval;
var reconnect = true;
var serverPacketReceiver = new PacketReceiver();
var clientCrypto = new ClientCrypto(settings);
var serverCrypto = new ServerCrypto(settings);
var connectionStartTime;
clientCrypto.setServer(serverCrypto);
serverCrypto.setClient(clientCrypto);
var checksum = 1;

function sendMessage(message) {
    //console.log(message);
    definitions.encode(message, index);
    clientCrypto.encryptPacket(message);
    //console.log('[#%d OUT] %s [%d]', index, EMsg[message.messageType], message.messageType);
    if (options.verbose && message.decoded && Object.keys(message.decoded).length) {
        jsome(message.decoded);
    }
    var header = Buffer.alloc(7);
    header.writeUInt16BE(message.messageType, 0);
    header.writeUIntBE(message.encrypted.length, 2, 3);
    header.writeUInt16BE(0, 5); // message.version, zero seems to work fine everywhere
    server.write(Buffer.concat([header, Buffer.from(message.encrypted)]));
    // console.log("Current tick: " + getCurrentTick())
}
function leadingZeros(number, siz) {
    var string = number + "";
    while (string.length < 4) string = "0" + string;
    return string;
}
function getCurrentTick() {
    return ((new Date().getTime() - connectionStartTime) / 50) | 0; // |0 to cut everything after dot/comma
}
function TagFromIds(highId, lowId) {
    var ret = "";
    var id = (lowId << 8) + highId;
    //console.log(id+"-0");
    id = id >>> 0;
    while (id > 0) {
        //console.log(id+"-1");
        var rem = Math.floor(id % jsonData.valid_characters.length);
        //console.log(rem+"-2");
        ret = jsonData.valid_characters[rem] + ret;
        id -= rem;
        id /= jsonData.valid_characters.length;
    }
    return ret;
}
function IdsFromTag(tag) {
    var id = 0;
    for (var i = 0; i < tag.length; i++) {
        var character = tag[i];
        var charIndex = jsonData.valid_characters.indexOf(character);

        if (charIndex == -1)
            return;
        //    throw new ArgumentException("Tag not a valid tag.");

        id *= jsonData.valid_characters.length;
        id += charIndex;
    }

    var high = id % 256;
    var low = (id - high) >>> 8;

    return {
        hi: high,
        lo: low
    };
}
function spacePad(text) {
    var string = text.toString();
    var places = 16;
    var zero = places - string.length + 1;
    return text + Array(+(zero > 0 && zero)).join(" ");
}
function getBot(gameserver) {
    for (var i = 0; i < bots.length; i++) {
        var bot = bots[i];
        if (bot.server == server) {
            return bot;
        }
    }
}
function getChest(index) {
    var count = Math.floor(index / (246));
    if (index >= 246) index = (index - (240) * count);
    if (index >= 246) index = (index - (240));
    //console.log(`Index: ${index} Chest: ${jsonData.chest_order[index]}`)
    return jsonData.chest_order[index];
}

server.on("data", function(chunk) {
    serverPacketReceiver.packetize(chunk, function(packet) {
        var message = {
            'messageType': packet.readUInt16BE(0),
            'length': packet.readUIntBE(2, 3),
            'version': packet.readUInt16BE(5),
            'payload': packet.slice(7, packet.length)
        };
        //console.log('[#%d IN ] %s [%d]', index, EMsg[message.messageType], message.messageType);
        clientCrypto.decryptPacket(message);
        definitions.decode(message, index);
        if (options.verbose && message.decoded && Object.keys(message.decoded).length) {
            jsome(message.decoded);
        }

        if (message.messageType == EMsg.ServerHello) {
            if (!bot) return console.log(`[ERROR] No account given to login!`);
            sendMessage({
                'messageType': EMsg.Login,
                'decoded': {
                    accountId: bot.accountId,
                    passToken: bot.passToken,
                    clientMajorVersion: settings.clientMajorVersion,
                    clientMinorVersion: settings.clientMinorVersion,
                    clientBuild: settings.clientBuild,
                    resourceSha: settings.contentHash,
                    UDID: "",
                    openUdid: "",
                    macAddress: "",
                    device: "",
                    advertisingGuid: "",
                    osVersion: "",
                    isAndroid: 1,
                    unknown_13: "",
                    androidID: "",
                    preferredDeviceLanguage: "",
                    unknown_16: 1,
                    preferredLanguage: 0,
                    facebookAttributionId: "",
                    advertisingEnabled: 1,
                    appleIFV: "",
                    appStore: 2,
                    kunlunSSO: "",
                    kunlunUID: "",
                    unknown_24: "",
                    unknown_25: "",
                    unknown_26: 0
                }
            });
        } else if (message.messageType == EMsg.LoginOk) {
            pingInterval = setInterval(() => {
                bot.ping = new Date().getTime();
                sendMessage({
                    'messageType': EMsg.KeepAlive,
                    'decoded': {}
                });
            }, 5000);
        } else if (message.messageType == EMsg.LoginFailed) {
            var code = message.decoded.errorCode;
            if (code == 7) {
                console.log('[#%d !!!] Login failed because of wrong content hash', index);
                var hash = JSON.parse(message.decoded.resourceFingerprintData).sha;
                console.log('[#%d !!!] Changing content hash in settings.json to %s', index, hash);
                settings.contentHash = hash;
                fs.writeFile("./settings.json", JSON.stringify(settings, null, '\t'));
            } else if (code == 8) {
                console.log('[#%d !!!] A new version of the game is available!', index);
                console.log('[#%d !!!] You need to determine it by yourself and change the values in config', index);
                console.log('[#%d !!!] Stopping program..', index);
                process.exit();
            } else {
                console.log('[#%d !!!] Login failed! Reason number: %d', index, code);
            }
            server.end();
        } else if (message.messageType == EMsg.KeepAliveOk) {
            sendMessage({
                'messageType': EMsg.ClientCapabilities,
                'decoded': {
                    ping: new Date().getTime() - bot.ping,
                    connectionInterface: "eth1"
                }
            });
        } else if (message.messageType == EMsg.Disconnected) {
            if (message.decoded.reason = 1) {
                console.log('[#%d ---] Someone else connected to this account!', index);
            }
            console.log('[#%d ---] Closing connection and reconnecting!', index);
            server.end();
        } else if (message.messageType == EMsg.OwnHomeData) {
            if (!connectionStartTime) {
                connectionStartTime = new Date().getTime();
            }
        } else if (message.messageType == EMsg.OutOfSync) {
            checksum = message.decoded.correct_checksum;
            sendMessage({
                'messageType': EMsg.EndClientTurn,
                'decoded': {
                    tick: getCurrentTick(),
                    checksum: checksum,
                    commands: [{
                        id: 502,
                        payload: {
                            tickStart: getCurrentTick(),
                            tickEnd: getCurrentTick(),
                            accountId: {
                                low: bot.accountId.low,
                                high: bot.accountId.high,
                                unsigned: false
                            },
                            chestId: 18
                        }
                    }],
                    unknown_3: -1,
                    unknown_4: -1,
                    unknown_5: -1,
                    unknown_6: -1
                }
            });
        }

        //me DISCORD
        if (message.messageType == EMsg.VisitedHomeData) {
            console.log('VISITED HOME DATA')
            let data = {};
            //console.log(message);
            var reader = ByteBuffer.fromBinary(message.decrypted);
            //console.log(reader);
            var unk1 = reader.readRrsInt32();
            var rank = reader.readRrsInt32();
            var unk3 = reader.readByte(); //ff = 8 cards / 3f = 6cards
            //console.log(unk1+"-"+unk2+"-"+unk3);
            var cardCount = 6;
            if (unk3 == -1) {
                cardCount = 8;
            } else if (unk3 == 63) {
                cardCount = 6;
            }
            var deck = [];
            for (var i = 0; i < cardCount; i++) {
                var CardId = reader.readRrsInt32();
                var CardLevel = reader.readRrsInt32();
                CardLevel = (parseInt(CardLevel) + 1);
                var CardUnk1 = reader.readRrsInt32();
                var CardCount = reader.readRrsInt32();
                var CardUnk2 = reader.readRrsInt32();
                var CardUnk3 = reader.readRrsInt32();
                var CardNew = reader.readRrsInt32();
                deck.push({
                    id: CardId,
                    level: CardLevel,
                    Unk1: CardUnk1,
                    Count: CardCount,
                    Unk2: CardUnk2,
                    Unk3: CardUnk3,
                    New: CardNew
                });
            }
            //var unk4 = reader.readByte();//always 00?
            var accountID = reader.readInt64(); //long
            var unk5 = reader.readRrsInt32();
            if (unk5 >= 1) {
                var unk50 = reader.readRrsInt32();
                var always1 = reader.readRrsInt32();
            }
            var unk5b = reader.readRrsInt32();
            for (var i = 0; i < unk5b; i++) {
                //bigger then 1
                var always30 = reader.readRrsInt32();
                var HighestTrophies = reader.readRrsInt32();
                var Trophies = reader.readRrsInt32();
                var LeaderboardNrOld = reader.readRrsInt32();
                var unk51 = reader.readRrsInt32();
            }
            var accountID1 = Long.fromValue({
                high: reader.readRrsInt32(),
                low: reader.readRrsInt32(),
                unsigned: false
            });
            let highId = reader.readRrsInt32();
            let lowId = reader.readRrsInt32();
            //console.log("HIGH: " + highId);
            //console.log("LOW: " + lowId)
            let hashtag = TagFromIds(highId, lowId);
            /*var accountID2 = Long.fromValue({
            high: reader.readRrsInt32(),
            low: reader.readRrsInt32(),
            unsigned: false
        });*/
            var accountID3 = Long.fromValue({
                high: reader.readRrsInt32(),
                low: reader.readRrsInt32(),
                unsigned: false
            });
            var accountName = reader.readIString();
            //console.log(`ACCOUNT NAME: ${accountName}`);
            //console.log(`ACCOUNTID_1: ${accountID1}`);

            var NrNameChange = reader.readRrsInt32();
            var Arena = reader.readRrsInt32();
            var Trophies = reader.readRrsInt32();
            var unk6 = reader.readRrsInt32();
            var TrophiesLegend = reader.readRrsInt32();
            var TrophiesSeasonHighest = reader.readRrsInt32();
            var always301 = reader.readRrsInt32();
            var BestSeasonLeaderboardNr = reader.readRrsInt32();
            var BestSeasonTrophies = reader.readRrsInt32();
            var unk6b = reader.readRrsInt32();
            var always302 = reader.readRrsInt32();
            var PreviousSeasonLeaderboardNr = reader.readRrsInt32();
            var PreviousSeasonTrophies = reader.readRrsInt32();
            var HighestTrophies = reader.readRrsInt32();
            var unk7 = reader.readRrsInt32();
            var unk8 = reader.readRrsInt32();

            var always7 = reader.readRrsInt32();
            //console.log(always7);

            var statItems1Count = reader.readRrsInt32();
            var statItems1 = [];
            for (var i = 0; i < statItems1Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32(); //<-
                var ItemValue = reader.readRrsInt32();
                statItems1.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            var unkItems1Count = reader.readRrsInt32();
            var unkItems1 = [];
            for (var i = 0; i < unkItems1Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32();
                var ItemValue = reader.readRrsInt32();
                unkItems1.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            var statItems2Count = reader.readRrsInt32();
            var statItems2 = [];
            for (var i = 0; i < statItems2Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32();
                var ItemValue = reader.readRrsInt32();
                statItems2.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            var unkItems2Count = reader.readRrsInt32();
            var unkItems2 = [];
            for (var i = 0; i < unkItems2Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32();
                var ItemValue = reader.readRrsInt32();
                unkItems2.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            var statItems3Count = reader.readRrsInt32();
            var statItems3 = [];
            for (var i = 0; i < statItems3Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32();
                var ItemValue = reader.readRrsInt32();
                statItems3.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            var unkItems3Count = reader.readRrsInt32();
            var unkItems3 = [];
            for (var i = 0; i < unkItems3Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32();
                var ItemValue = reader.readRrsInt32();
                unkItems3.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            var unkItems4Count = reader.readRrsInt32(); //always0 ?
            var unkItems4 = [];
            for (var i = 0; i < unkItems4Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32();
                var ItemValue = reader.readRrsInt32();
                unkItems4.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            var Gems = reader.readRrsInt32();
            var GemsFree = reader.readRrsInt32();
            var Exp = reader.readRrsInt32();
            var PlayerLvl = reader.readRrsInt32();
            var unk100 = reader.readRrsInt32();
            var unk109 = reader.readRrsInt32();
            //console.log(unk109);
            var clanIDHigh = 0;
            var clanIDLow = 0;
            var clanName = "";
            var clanBadge = 0;
            var clanRole = 0;
            if (unk109 >= 8) {
                var clanIDHigh = reader.readRrsInt32();
                var clanIDLow = reader.readRrsInt32();
                var clanName = reader.readIString();
                var clanBadge = reader.readRrsInt32();
                var clanRole = reader.readRrsInt32();
            }
            var GamesPlayed = reader.readRrsInt32();
            var MatchesPlayed = reader.readRrsInt32();
            var Unk4 = reader.readRrsInt32();
            var Wins = reader.readRrsInt32();
            var Loses = reader.readRrsInt32();
            var WinStreak = reader.readRrsInt32();
            var Unk6 = reader.readRrsInt32();
            var Unk7 = reader.readRrsInt32();
            var Unk8 = reader.readRrsInt32();
            var Unk9 = reader.readRrsInt32();
            var Unk10 = reader.readRrsInt32();
            var Unk11 = reader.readRrsInt32();
            var Unk12 = reader.readRrsInt32();
            var Unk13 = reader.readRrsInt32();
            var Unk14 = reader.readRrsInt32();
            var Unk15 = reader.readRrsInt32();
            var Unk16 = reader.readRrsInt32();
            var Unk17 = reader.readRrsInt32();
            var Unk18 = reader.readRrsInt32();
            var Unk19 = reader.readRrsInt32();
            var Unk20 = reader.readRrsInt32();
            /*if (message.decoded.reason = 1) {
        console.log('[#%d ---] Someone else connected to this account!', index)
    }*/
            if (!accountName || 0 === accountName.length) {
                accountName = "   ‍   ";
            }
            /*
            18 = league 6
            17 = league 5
            16 = league 4
            15 = league 3
            14 = league 2
            13 = league 1
            12 = arena 11
            8 = arena 10
            11 = arena 9
            10 = arena 8
            9 = arena 7
            7 = arena 6
            6 = arena 5
            5 = arena 4
            4 = arena 3
            3 = arena 2
            2 = arena 1
            */
            var ArenaNr = "";
            var League = 0;
            switch (Arena) {
                case 21:
                    ArenaNr = 11;
                    League = 9;
                    break;
                case 20:
                    ArenaNr = 11;
                    League = 8;
                    break;
                case 19:
                    ArenaNr = 11;
                    League = 7;
                    break;
                case 18:
                    ArenaNr = 11;
                    League = 6;
                    break;
                case 17:
                    ArenaNr = 11;
                    League = 5;
                    break;
                case 16:
                    ArenaNr = 11;
                    League = 4;
                    break;
                case 15:
                    ArenaNr = 11;
                    League = 3;
                    break;
                case 14:
                    ArenaNr = 11;
                    League = 2;
                    break;
                case 13:
                    ArenaNr = 11;
                    League = 1;
                    break;
                case 12:
                    ArenaNr = 11;
                    League = 0;
                    break;
                case 8:
                    ArenaNr = 10;
                    break;
                case 11:
                    ArenaNr = 9;
                    break;
                case 10:
                    ArenaNr = 8;
                    break;
                case 9:
                    ArenaNr = 7;
                    break;
                case 7:
                    ArenaNr = 6;
                    break;
                case 6:
                    ArenaNr = 5;
                    break;
                case 5:
                    ArenaNr = 4;
                    break;
                case 4:
                    ArenaNr = 3;
                    break;
                case 3:
                    ArenaNr = 2;
                    break;
                case 2:
                    ArenaNr = 1;
                    break;
                case 1:
                    ArenaNr = 0;
                    break;
            }
            data["username"] = accountName;
            data["tag"] = hashtag;
            data["trophies"] = {
                current: Trophies,
                legend: TrophiesLegend
            };
            data["level"] = PlayerLvl;
            data["experience"] = Exp;
            data["rank"] = rank;
            let info = [];
            info.push({
                title: "Username",
                text: `${accountName}`,
                inline: true
            });
            info.push({
                title: "Tag",
                text: `#${hashtag}`,
                inline: true
            });
            info.push({
                title: "Trophies",
                text: `${Trophies}`,
                inline: true
            });
            info.push({
                title: "Level",
                text: `${PlayerLvl}`,
                inline: true
            });
            info.push({
                title: "Experience",
                text: `${Exp}/${jsonData.exp_levels[PlayerLvl]}`,
                inline: true
            });
            if (unk109 >= 8) {
                var clanTag = TagFromIds(clanIDHigh, clanIDLow);

                data["clan"] = {
                    name: clanName,
                    tag: clanTag,
                    role: jsonData.alliances.roles[clanRole - 1],
                    badge_url: `http://statsroyale.com/images/badges/1600${leadingZeros(clanBadge-1)}.png`,
                    badge_id: clanBadge
                };
                info.push({
                    title: "Clan Name",
                    text: `${clanName}`,
                    inline: true
                });
                info.push({
                    title: "Clan Tag",
                    text: `#${clanTag}`,
                    inline: true
                });
                info.push({
                    title: "Clan Role",
                    text: `${jsonData.alliances.roles[clanRole-1]}`,
                    inline: true
                });
            } else {
                data["clan"] = {
                    name: null,
                    tag: null,
                    role: null
                };
                info.push({
                    title: "Clan",
                    text: `Not Available`,
                    inline: true
                });
            }
            let stats = [];
            if (rank > 0) stats.push({
                title: "Rank",
                text: `${rank}`,
                inline: true
            });
            var statArray3 = statItems3;
            for (var i = 0; i < statArray3.length; i++) {
                switch (statArray3[i].Nr) {
                    case 6:
                        data["trophies"]["highest"] = statArray3[i].Value;
                        stats.push({
                            title: "Personal Best",
                            text: `${statArray3[i].Value}`,
                            inline: true
                        });
                        stats.push({
                            title: "Legend Trophies",
                            text: `${TrophiesLegend}`,
                            inline: true
                        });
                        break;
                }
            }
            var statArray = statItems1;
            var ChestOrderIndex = 0;
            var ChestCount = 0;
            var WinsToSuperMagicalChest = -1;
            var WinsToLegendaryChest = -1;
            var WinsToEpicChest = -1;
            data["chests"] = {};
            for (var i = 0; i < statArray.length; i++) {
                switch (statArray[i].Nr) {
                    case 0:
                        //text += "\n Gems: "+statArray[i].value;
                        break;
                    case 1:
                        data["gold"] = statArray[i].Value;
                        data["gems"] = Gems;
                        stats.push({
                            title: "Gold",
                            text: `${statArray[i].Value}`,
                            inline: true
                        });
                        stats.push({
                            title: "Gems",
                            text: `${Gems}`,
                            inline: true
                        });
                        break;
                    case 2:
                        data.chests["order_index"] = statArray[i].Value;
                        ChestOrderIndex = statArray[i].Value;
                        break;
                    case 3:
                        data.chests["count"] = statArray[i].Value;
                        ChestCount = statArray[i].Value;
                        break;
                        break;
                    case 12:
                        data.chests["super_magical"] = statArray[i].Value - ChestOrderIndex;
                        WinsToSuperMagicalChest = statArray[i].Value - ChestOrderIndex;
                        break;
                    case 15:
                        data.chests["legendary"] = statArray[i].Value - ChestOrderIndex;
                        WinsToLegendaryChest = statArray[i].Value - ChestOrderIndex;
                        break;
                    case 22:
                        data.chests["epic"] = statArray[i].Value - ChestOrderIndex;
                        WinsToEpicChest = statArray[i].Value - ChestOrderIndex;
                        break;
                    default:
                        break;
                }
            }
            data["wins"] = Wins;
            data["losses"] = Loses;
            data["draws"] = (GamesPlayed - Loses - Wins);
            stats.push({
                title: "Wins",
                text: `${Wins}`,
                inline: true
            });
            stats.push({
                title: "Losses",
                text: `${Loses}`,
                inline: true
            });
            stats.push({
                title: "Draws",
                text: `${(GamesPlayed - Loses - Wins)}`,
                inline: true
            });
            //TODO in progress

            for (var i = 0; i < statArray3.length; i++) {
                switch (statArray3[i].Nr) {
                    case 7:
                        data["three_crown_wins"] = statArray3[i].Value;
                        stats.push({
                            title: "Three Crowns",
                            text: `${statArray3[i].Value}`,
                            inline: true
                        });
                        break;
                    case 8:
                        data["cards_found"] = statArray3[i].Value;
                        stats.push({
                            title: "Cards Found",
                            text: `${statArray3[i].Value}/71`,
                            inline: true
                        });
                        break;
                    case 9:
                        let favCard = jsonData.cards.ids[statArray3[i].Value] || statArray3[i].Value;
                        if (!jsonData.cards.ids[statArray3[i].Value]) client.users.get('228781414986809344').send(`**Card Hex:** ${statArray3[i].Value}\n**User:** ${accountName} (#${data.tag})\n**Clan:** ${data.clan.name} (#${data.clan.tag})`);
                        data["favorite_card_id"] = statArray3[i].Value;
                        data["favoritd_card"] = favCard;
                        stats.push({
                            title: "Favorite Card",
                            text: `${favCard}`,
                            inline: true
                        });
                        break;
                    case 16:
                        //text += "\n Wins: "+statArray[i].Value; ??????
                        break;
                    default:
                        break;
                }
            }
            data["deck"] = [];
            var deckString = "```Python\n";
            for (let i = 0; i < deck.length; i++) {
                /*if (deck[i].Id === 0 || deck[i].id > cards.length) {
                    console.log("DECK[i]:" + deck[i].id);
                    continue
                }*/
                let card = jsonData.cards.numbers[deck[i].id - 1] || "Not Available";
                if (!jsonData.cards.numbers[deck[i].id - 1] || jsonData.cards.numbers[deck[i].id - 1] === "Coming Soon") client.users.get('228781414986809344').send(`Unkown Card ID: ${deck[i].id - 1}`);
                deckString += `${spacePad(card)} lvl ${deck[i].level}\n`;
                deck[i]["name"] = card;
                data["deck"].push(deck[i]);
            }
            deckString += "```";
            let battleDeck = [{
                title: "Battle Deck",
                text: deckString,
                inline: false
            }];
            data.chests["index"] = ChestOrderIndex;
            data.chests["cycle"] = [];
            data.chests["fullcycle"] = [];
            var chestCycleString = "```Python\n";
            //TODO Wooden emoji
            for (let i = 0; i < 7; i++) {
                let chest = getChest(ChestOrderIndex+i);
                chestCycleString += `[${i}] ${chest}\n`;
                data.chests["cycle"].push(chest);
            }
            for (let i = 0; i < 240; i++) {
                let chest = getChest(ChestOrderIndex+i);
                data.chests.fullcycle.push(chest);
            }
            chestCycleString += "```";
            let chestCycle = [{
                title: "Chest Cycle",
                text: chestCycleString,
                inline: false
            }];
            var specialChestsString = "```Python\n";
            if (WinsToSuperMagicalChest > -1) {
                specialChestsString += `Super Magical | ${WinsToSuperMagicalChest}\n`;
            }
            if (WinsToLegendaryChest > -1) {
                specialChestsString += `\nLegendary     | ${WinsToLegendaryChest}\n`;
            }
            if (WinsToEpicChest > -1) {
                specialChestsString += `Epic          | ${WinsToEpicChest}\n\`\`\``;
            }
            if (!(WinsToSuperMagicalChest > -1) && !(WinsToLegendaryChest > -1) && !(WinsToEpicChest > -1)) specialChestsString += "Not Available\n\`\`\`";
            let specialChests = [{
                title: "Chests Until",
                text: specialChestsString,
                inline: false
            }];


            var arena_URL = jsonData.urls.arenas[ArenaNr] ? jsonData.urls.arenas[ArenaNr] : "http://clashstat.com/images/arenas/3600.png";
            arena_URL = League > 0 ? jsonData.urls.leagues[League - 1] : arena_URL;
            data["arena_url"] = arena_URL;

            //Data received_data
            if (queue[data.tag]) {
                queue[data.tag].received_data = data;
                if (!queue[data.tag].request) return console.log(`[WARNING] No request given to API call!`);
                //console.log(`[LOG] Emitting data for #${data.tag}`);
                server.emit(queue[data.tag].request,queue[data.tag]);
            } else {
                console.log(`Player info recevied for #${hashtag} but was not requested.`);
            }
        } else {
            //console.log("MESSAGE TYPE: " + message.messageType);
        }

        if (message.messageType == EMsg.AllianceData) {
            let data = {};
            var reader = ByteBuffer.fromBinary(message.decrypted);
            data["name"] = message.decoded.header.name;
            data["description"] = message.decoded.description;
            data["badge_id"] = message.decoded.header.badge;
            data["badge_url"] = `http://statsroyale.com/images/badges/${data.badge_id}.png`;
            data["tag"] = TagFromIds(message.decoded.header.Id.high, message.decoded.header.Id.low);
            data["type_id"] = message.decoded.header.type;
            data["type"] = jsonData.alliances.types[message.decoded.header.type] ? jsonData.alliances.types[message.decoded.header.type] : message.decoded.header.type;
            data["numberOfMembers"] = message.decoded.header.numberOfMembers;
            if (data.numberOfMembers === 50) data.type = `Full (${data.type})`;
            data["score"] = message.decoded.header.score;
            data["requiredScore"] = message.decoded.header.requiredScore;
            data["currentRank"] = message.decoded.header.currenRank;
            data["donations"] = message.decoded.header.donations;
            data["region_id"] = message.decoded.header.region;
            data["members"] = message.decoded.members;
            for (let i = 0; i < data.members.length; i++) {
                data.members[i]["tag"] = TagFromIds(data.members[i].homeID.high, data.members[i].homeID.low) || "Error";
                data.members[i]["role_id"] = data.members[i].role;
                data.members[i]["role"] = jsonData.alliances.roles[data.members[i].role] || data.members[i].role;
            }
            //Data received_data
            if (queue[data.tag]) {
                queue[data.tag].received_data = data;
                server.emit(queue[data.tag].request,queue[data.tag]);
            } else {
                console.log(`Aliance info received for #${data.tag} but was not requested.`);
            }
        }
    });
});

class ClashRoyaleAPI extends EventEmitter{
    constructor(executor){
        super();
    }

    eventTest(){
        this.emit("event");
        console.log(this.token);
    }
}

/*
var ClashRoyaleAPI = {
    login: (account) => {
        return new Promise((resolve, reject) => {
            bot = {
                'accountId': Long.fromValue({
                    high: account.high,
                    low: account.low,
                    unsigned: false
                }),
                'passToken': account.token
            }
            server.connect(9339, "game.clashroyaleapp.com", function() {
                console.log('[#' + index + ' +++] Connected! Remote: %s:%d, local: %s:%d',
                    server.remoteAddress, server.remotePort, server.localAddress, server.localPort);
                sendMessage({
                    'messageType': EMsg.ClientHello,
                    'decoded': {
                        'protocol': 1,
                        'keyVersion': settings.keyVersion,
                        'majorVersion': settings.clientMajorVersion,
                        'minorVersion': settings.clientMinorVersion,
                        'build': settings.clientBuild,
                        'contentHash': settings.contentHash,
                        'deviceType': 2,
                        'appStore': 2
                    }
                });
            });
            server.on("connect", function(chunk) {
                this.emit("ready",chunk)
                resolve('Connected');
            });
        });

    },
    visitHome: (tag) => {
        return new Promise((resolve, reject) => {
            var response = "Hashtags should only contain these characters: " + "\n";
            response += "**Numbers:** 0, 2, 8, 9 " + "\n";
            response += "**Letters:** P, Y, L, Q, G, R, J, C, U, V " + "\n";
            if (!checkTag(tag)) reject(response);
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            sendMessage({
                'messageType': EMsg.VisitHome,
                'decoded': {
                    accountID: Long.fromValue({
                        low: tagIDLow,
                        high: tagIDHigh,
                        unsigned: false
                    })
                }
            });
            resolve('Success!');
        });
    }
}
module.exports = ClashRoyaleAPI;*/

/*
queue[tag] = {
    received_data: false,
    request:"save",
    raw: false,
    message: message,
}
*/


process.on("unhandledRejection", err => {
    console.error("Uncaught Promise Error: \n" + err.stack);
});
