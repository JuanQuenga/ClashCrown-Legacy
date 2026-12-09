'use strict';
var net = require('net');
var fs = require('fs');
var savedPath = './saved.json';
var guildsPath = './guilds.json';
var util = require('util');
var milliseconds = new Date().getTime();
var disconnections = 0;
// Or 'w' to truncate the file every time the process starts.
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
var jsonData = require('./data.json');
var drafts = {};
var connected = false;
const Discord = require('discord.js');
const client = new Discord.Client();
var jsonTexts = './texts.json';
var settings = require('./settings.json');
var accounts = require('./accounts.json');
let textsJson = JSON.parse(fs.readFileSync(jsonTexts, 'utf8'));
let savedJson = JSON.parse(fs.readFileSync(savedPath, 'utf8'));
let guildsJson = JSON.parse(fs.readFileSync(guildsPath, 'utf8'));
//let discordToken = '<redacted>'; //Stable
let discordToken = process.env.DISCORD_TOKEN; // was hardcoded in 2017, redacted
client.login(discordToken);

var definitions = new Definitions(options);
var bots = [];
accounts.forEach(obj => {
    bots.push({
        'accountId': Long.fromValue({
            high: obj.accountIdHigh,
            low: obj.accountIdLow,
            unsigned: false
        }),
        'passToken': obj.passToken
    });
    console.log("[## ###] Adding account with id: [high: %d, low: %d], passToken: %s...",
        obj.accountIdHigh, obj.accountIdLow, obj.passToken.substr(0, 6));
});

// I'll leave it here for me to test stuff, however feel free to add your own code here
if (options.debug1) {
    var wr = new ByteBuffer(0);
    definitions.encode_field(wr, 'RRSINT32', null, 17, -1);
    wr.printDebug();
    return;
} else if (options.debug2) {

    return;
} else if (options.debug3) {

}

var counter = 0;
var index = 0;
var bot = bots[0];
function commas(x) {
    return x.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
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
function checkTag(tag, message) {
    for (var i = 0; i < tag.length; i++) {
        if (!jsonData.valid_characters.includes(tag[i])) {
            var response = "Hashtags should only contain these characters: " + "\n";
            response += "**Numbers:** 0, 2, 8, 9 " + "\n";
            response += "**Letters:** P, Y, L, Q, G, R, J, C, U, V " + "\n";
            message.channelsend(response);
            return false;
        }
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
    while (index >= 240) {
        index -= 240;
    }
    return jsonData.chest_order[index];
}
function getText(key,user_id) {
    if (!textsJson[key]) return key;
    let user = savedJson[user_id];
    if (!user) return textsJson[0]; //English
    if (!textsJson[key][user.language]) return key;
    return textsJson[key][user.language];
}
String.prototype.capitalize = function() {
    return this.toLowerCase().charAt(0).toUpperCase() + this.slice(1);
}
function connect() {
    server.connect(9339, "game.clashroyaleapp.com", function() {
        connected = true;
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
}
connect();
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
            let data = {};
            //console.log(message);
            var reader = ByteBuffer.fromBinary(message.decrypted);
            //console.log(reader);
            var unk1 = reader.readRrsInt32();
            var rank = reader.readRrsInt32();
            var unk3 = reader.readByte(); //ff = 8 cards / 3f = 6cards
            var unk3b = reader.readByte(); //Client Update (June 2017)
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
            var unk5c = reader.readByte(); //Client Update (June 2017)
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
            var unk6b = reader.readRrsInt32(); //Client Update (June 2017)
            var TrophiesLegend = reader.readRrsInt32();
            var TrophiesSeasonHighest = reader.readRrsInt32();
            var always301 = reader.readRrsInt32();
            var BestSeasonLeaderboardNr = reader.readRrsInt32();
            var BestSeasonTrophies = reader.readRrsInt32();
            var unk6 = reader.readRrsInt32();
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
            /* [START] Client Update (June 2017) */
            var unkItems5Count = reader.readRrsInt32();
            var unkItems5 = [];
            for (var i = 0; i < unkItems5Count; i++) {
                var ItemTagType = reader.readRrsInt32();
                var ItemNr = reader.readRrsInt32();
                var ItemValue = reader.readRrsInt32();
                unkItems5.push({
                    TagType: ItemTagType,
                    Nr: ItemNr,
                    Value: ItemValue
                });
            }
            /* [END] Client Update (June 2017) */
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
            if (unk109 >= 8) {
                var clanTag = TagFromIds(clanIDHigh, clanIDLow);
                data["clan"] = {
                    name: clanName,
                    tag: clanTag,
                    role: jsonData.alliances.roles[clanRole - 1],
                    badge_url: `http://statsroyale.com/images/badges/1600${leadingZeros(clanBadge-1)}.png`,
                    badge_id: clanBadge
                };
            } else {
                data["clan"] = {
                    name: null,
                    tag: null,
                    role: null
                };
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
                        data["favorite_card"] = favCard;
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
            for (let i = 0; i < deck.length; i++) {
                let card = jsonData.cards.numbers[deck[i].id - 1] || "Not Available";
                if (!jsonData.cards.numbers[deck[i].id - 1] || jsonData.cards.numbers[deck[i].id - 1] === "Coming Soon") client.users.get('228781414986809344').send(`Unkown Card ID: ${deck[i].id - 1}\n**User:** ${accountName} (#${data.tag})\n**Clan:** ${data.clan.name} (#${data.clan.tag})`);
                deck[i]["name"] = card;
                data["deck"].push(deck[i]);
            }
            data.chests["index"] = ChestOrderIndex;
            console.log(`ChestOrderIndex: ${ChestOrderIndex}`);
            data.chests["cycle"] = [];
            for (let i = 0; i < 7; i++) {
                data.chests["cycle"].push(getChest(ChestOrderIndex+i));
            }
            data.chests["fullcycle"] = [];
            for (let i = 0; i < 240; i++) {
                let chest = getChest(ChestOrderIndex+i);
                data.chests.fullcycle.push(chest);
            }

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

client.on('ready', () => {
    disconnections = 0;
    client.user.setGame("#help");
    savedJson = JSON.parse(fs.readFileSync(savedPath, 'utf8'));
    console.log(`${client.user.username} has successfully logged in! Currently on ${client.guilds.size} servers!`);
});
client.on('disconnect', event => {
    disconnections += 1;
    console.log(`[DICONNECT:${event.code}] ${event.reason}`);
    if (event.code === 1000) {
        console.log(`[NOTICE] Disconnect with event code 1000. Exiting process...`);
        process.exit();
    }
    if (disconnections >= 10) {
        console.log(`[NOTICE] ${disconnections} failed attempts on reconnecting. Exiting proces...`)
    }
    console.log(`[ATTEMPT:${disconnections}] Attempting to login again...`);
    client.login(discordToken).catch(err => {
        console.log(`[ERROR] Error when attempting to login after disconnect.\n${err}`);
        process.exit();
    });
});
client.on("message", async message => {
    if (!message.content.startsWith("#")) return;
    let command = message.content.split(" ")[0].replace("#", "").toLowerCase();
    let getRawData = message.content.split(" ")[2] === "true" ? message.content.split(" ")[2] : null;
    if (message.author.id === "228781414986809344" || message.author.id === "163573955347611648" || message.author.id === "109512286506319872" || message.author.id === "217276714244505600") {
        if (command === "servers") {
            let string = "```Markdown";
            for (let guild of client.guilds.values()) {
                string += `\n${guild.name}`;
            }
            string += "\n```";
            message.channel.send(`I'm currently in these servers!\n${string}`,{split:true});
        }
    }
    if (command === "bot") {
        let ms = client.uptime;
        let x = ms / 1000;
        let seconds = x % 60;
        x /= 60;
        let minutes = x % 60;
        x /= 60;
        let hours = x % 24;
        x /= 24;
        let days = x;
        const embed = new Discord.RichEmbed();
        embed.setAuthor(`${client.user.username}`, client.user.displayAvatarURL);
        embed.setColor(0xF0E547);
        embed.setFooter(jsonData.embed.footer);
        embed.addField("Powered By", "[node-cr-proxy](https://github.com/royale-proxy/node-cr-proxy)", true);
        embed.addField("Servers", client.guilds.size, true);
        embed.addField("Saved Tags", Object.keys(savedJson).length, true);
        embed.addField("Support Server", "[Discord](https://discord.gg/8YbUphc)", true);
        embed.addField("Invite Link", `[Click Here](https://discordapp.com/oauth2/authorize?permissions=278528&scope=bot&client_id=${client.user.id})`, true);
        embed.addField("Donate", "[PayPal](https://paypal.me/jayq)", true);
        embed.addField("Developers", "[tryso](https://discord.gg/5TRPdBr) & [harmiox](https://discord.gg/8YbUphc)", true);
        embed.addField("Uptime", `${Math.floor(days)}days ${Math.floor(hours)}hours ${Math.floor(minutes)}minutes ${Math.floor(seconds)}seconds`, true);
        message.channel.send({embed});
    } else if (command === "language") {
        let content = '```Markdown';
        for (let i in textsJson.languages) {
            content += `\n${i}. ${textsJson.languages[i]}`;
        }
        content += '\n```';

        const embed = new Discord.RichEmbed();
        embed.setAuthor(`${client.user.username}`, client.user.displayAvatarURL);
        embed.setColor(jsonData.embed.color);
        embed.setDescription(`${getText('select_language',null)}\n\n` + content);
        embed.setFooter(jsonData.embed.footer);

        message.channel.send({embed});
    } else if (command === "channel") {
        if (!message.member.hasPermission("ADMINISTRATOR")) return message.channel.send("You lack the 'ADMINISTRATOR' permission.");
        if (message.content.split(" ")[1] === "reset") {
            delete guildsJson[message.guild.id];
            return message.channel.send("Channels reset.");
        } else if (message.content.split(" ")[1] === "private") {
            let channels = [];
            guildsJson[message.guild.id] = channels;
            updateJsonSync(guildsPath, guildsJson);
            return message.channel.send("I can now only be used via direct message.");
        }
        let channels = message.mentions.channels.map(function(channel) {
           return channel.id;
       });
        if (channels.length === 0) channels = [message.channel.id];
        guildsJson[message.guild.id] = channels;
        updateJsonSync(guildsPath, guildsJson);
        message.channel.send("I've been locked to those channels!");
    } else if (command === "toggle") {
        message.channel.send(`This feature has been disabled due to cross platform improvements!`);
        /*
        let toggle = true;
        if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
        toggle = !savedJson[message.author.id].toggle ? true : false;
        savedJson[message.author.id]["toggle"] = toggle;
        updateJsonSync(savedPath, savedJson);
        message.channel.send(`Emoji's have been to **${toggle}**`);*/
    } else if (command === "help") {
        let string = "```Markdown";
        string += "\n#profile 9R9CLVUQ\n> View player info, stats, deck, chests! (more to come)";
        string += "\n#info 9R9CLVUQ\n> View general player info.";
        string += "\n#stats 9R9CLVUQ\n> View player stats.";
        string += "\n#deck 9R9CLVUQ\n> View battle deck.";
        string += "\n#chests 9R9CLVUQ\n> View chest cycle & chests until(SMC,Leggie, and Epic).";
        string += "\n#clan 2QQVV0\n> View clan information and stats! (clan management coming soon)";
        string += "\n#save 9R9CLVUQ\n> Save your player tag so you never have to type it out again! This will also save your clan tag if you're in a clan.";
        string += "\n\n#invite\n> Want me on your server?";
        string += "\n#bot\n> View bot stats.";
        string += "\n#channel\n> Set the channel(s) that the bot responds in. Defaults to the channel the command is used in. Use channel mentions if you want to lock to more than one channel.";
        string += "\n#draft\n> Coming Soon!";
        string += "\n```";
        message.author.send(string);
    } else if (command === "update") {
        //TODO Update jsonData via command.
    } else if (command === "avatar") {
        if (message.author.id !== '228781414986809344') return;
        client.user.setAvatar(message.content.split(' ').slice(1).join(' ')).then(() => {message.channel.send(`Done.`)}).catch((e)=>{message.channel.send(`**Error:** ${e}`)});
    } else if (command === "username") {
        if (message.author.id !== '228781414986809344') return;
        client.user.setUsername(message.content.split(' ').slice(1).join(' ')).then(() => {message.channel.send(`Done.`)}).catch((e)=>{message.channel.send(`**Error:** ${e}`)});
    } else if (command === "draft") {
        let opponent = message.mentions.users.first();
        if (!opponent) return message.reply(` you need to mention a user to draft with.`);
        if (drafts[message.author.id]) return message.reply(` you already have an active draft going.`);
        let cardsArray = Object.keys(jsonData.emojis.cards).map(function (key) { return key; });
        let playerOneId = message.author.id;
        let playerTwoId = opponent.id;
        drafts[message.author.id] = {
            "cards":cardsArray,
            playerOneId:[],
            playerTwoId:[]
        };
        message.channel.send(`A draft has been started! You'll both receive a direct message to choose your cards!`);
        let cardCollection = Object.keys(jsonData.emojis.cards).map(function (key) { return client.emojis.get(jsonData.emojis.cards[key]); });
        message.channel.send(cardCollection.toString().length)
        message.channel.send(cardCollection).catch(e => console.log(cardCollection.toString()));
        /*message.author.send(`Test`);
        opponent.send(`Test`);
        let home = new Discord.MessageCollector(message.author.dmChannel,m => m);
        let visitor = new Discord.MessageCollector(opponent.dmChannel,m => m);*/
    } else if (command === "graph") {
        let url = 'http://chart.apis.google.com/chart?cht=lxy&chs=700x200&chxt=y&chg=0,100&chd=t:1496666096789,1496579696789,1496493296789,1496406896789,1496320496789|5200,5124,5100,5000,5258&chco=FF0000,00FF00&chls=4&chm=o,FF0000,0,-1,8&chdlp=t&chds=1496320496789,1496666096789,5000,5258&chf=bg,s,00000000';
        const embed = new Discord.RichEmbed();
        embed.setAuthor(message.author.tag, message.author.displayAvatarURL);
        embed.setThumbnail('https://images-ext-2.discordapp.net/external/5xBcK7VDRuozQyzfOtXUSwW7lIAJBs1xjI9MVAkBgNk/http/clashstat.com/images/arenas/360c.png?width=160&height=160');
        embed.setColor(jsonData.embed.color);
        embed.setFooter(`/r/ClashRoyale API v3`);
        embed.setDescription(`Trophies Over Time`);
        embed.setImage(url);
        message.channel.send({embed});
    } else if (command === "invite") {
        message.channel.send(`Here is the link to add me to your server!\n<https://discordapp.com/oauth2/authorize?permissions=278528&scope=bot&client_id=${client.user.id}>`);
    } else { //Commands that require a tag
        if (connected === false) return message.reply(` the game is currently undergoing maintenance. Try again later.`);
        //if (message.author.id !== "228781414986809344") return message.reply("I'm currently undergoing maintenance. Please try again later.");
        if (message.guild) {
            const member = await message.guild.fetchMember(client.user);
            if (!member.hasPermission("EMBED_LINKS")) return message.channel.send("I lack the 'EMBED_LINKS' permission.");
        }
        let guild = message.guild ? message.guild.id : 0;
        if (guildsJson[guild]) {
            //if (guildsJson[guild].indexOf(message.channel.id) < 0) return;
        }
        //return message.channel.send("Currently undergoing maintenance to better you experience!");
        if (command === "save") {
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return;
            if (queue[tag]) return message.channel.send("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"save",
                raw: false,
                message: message,
            }
            //Send request to game.clashroyaleapp.com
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
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
            },2500);
        }
        if (command === "profile") {
            if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return; //Response is sent inside checkTag()
            if (queue[tag]) return message.channel.send("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"player_profile",
                raw: false,
                message: message
            }
            //Send request to game.clashroyaleapp.com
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
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
            },2500);
        }
        if (command === "info") {
            if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return; //Response is sent inside checkTag()
            if (queue[tag]) return message.channel.send("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"player_info",
                raw: false,
                message: message
            }
            //Send request to game.clashroyaleapp.com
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
            //If data not received
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
            },2500);
        }
        if (command === "stats") {
            if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return; //Response is sent inside checkTag()
            if (queue[tag]) return message.channel.send("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"player_stats",
                raw: false,
                message: message
            }
            //Send request to game.clashroyaleapp.com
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
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
            },2500);
        }
        if (command === "deck") {
            if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return; //Response is sent inside checkTag()
            if (queue[tag]) return message.channelsend("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"player_deck",
                raw: false,
                message: message
            }
            //Send request to game.clashroyaleapp.com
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
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
            },2500);
        }
        if (command === "chests") {
            console.log("chests")
            if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return; //Response is sent inside checkTag()
            if (queue[tag]) return message.channel.send("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"player_chests",
                raw: false,
                message: message
            }
            //Send request to game.clashroyaleapp.com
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
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
            },2500);
        }
        if (command === "clan") {
            //return message.reply("I'm sorry but this feature is currently broken due to a client update. We will fix this as soon we fix the chest cycle :)");
            if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].clan;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].clan;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return;
            if (queue[tag]) return message.channel.send("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"clan_info",
                raw: false,
                message: message
            }
            //Send request to game.clashroyaleapp.com
            sendMessage({
                'messageType': EMsg.AskForAllianceData,
                'decoded': {
                    allianceId: Long.fromValue({
                        low: tagIDLow,
                        high: tagIDHigh,
                        unsigned: false
                    })
                }
            });
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch clan information for that tag.");
                }
            },2500);
        }
        if (command === "tournament") {
            //Packets done by Tryso

            //Send request to game.clashroyaleapp.com
            sendMessage({
                'messageType': 14324,
                'decoded': {
                    searchString: "yolo",
                    desiredRegion: 0,
                    minMembers: 1,
                    maxMembers: 50,
                    minTrophies: 0,
                    findOnlyJoinableClans: false,
                    unknown_6: 0,
                    unknown_7: 0
                }
            });
        }
        if (command === "cycle") {
            if (!savedJson[message.author.id]) return message.channel.send("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.send("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.send("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return; //Response is sent inside checkTag()
            if (queue[tag]) return message.channel.send("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            queue[tag] = {
                received_data: false,
                request:"player_cycle",
                raw: false,
                message: message
            }
            //Send request to game.clashroyaleapp.com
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
            message.reply(` I'm fetching your full chest cycle. I'll send it to you via direct message.`);
            client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
            },2500);
        }
    }
});
server.on("save",object => {
    delete queue[object.received_data.tag];
    savedJson[object.message.author.id] = {
        user: object.received_data.tag,
        clan: object.received_data.clan.tag
    };
    updateJsonSync(savedPath, savedJson);
    object.message.reply(" your player & clan tag has been linked to your discord account! You no longer have to supply a tag for any commands.");
});

function addPlayerInfo(embed,object) {
    embed.addField(getText("TID_LEVEL",object).replace('<LEVEL>','') , object.received_data.level || '0', true);
    embed.addField(getText("TID_EXPERIENCE",object), `${commas(object.received_data.experience)}/${commas(jsonData.exp_levels[object.received_data.level])}`, true);
    embed.addField(getText("TID_ALLIANCE_NAME",object), object.received_data.clan.name || '\u200b', true);
    embed.addField(getText("TID_GUILD_TAG",object), `#${object.received_data.clan.tag}`, true);
    embed.addField(getText("TID_ALLIANCE_ROLE",object), getText(object.received_data.clan.role,object) || getText("TID_NOT_AVAILABLE",object), true);
    embed.addField(getText("TID_CARDS_FOUND",object), object.received_data.cards_found || '0', true);
    embed.addField(getText("TID_CURRENT_FAVOURITE",object), getText(object.received_data.favorite_card,object) || getText("TID_NOT_AVAILABLE",object), true);
    embed.addField(getText("TID_CARDS_DONATED",object), 'Coming Soon', true);
}
function addPlayerStats(embed,object) {
    embed.addField(getText("TID_TROPHIES",object).capitalize(), commas(object.received_data.trophies.current) || '0', true);
    embed.addField(getText("TID_HIGHEST_TROPHIES",object), commas(object.received_data.trophies.highest) || '0', true);
    embed.addField(getText("TID_LEGEND_TROPHY",object), commas(object.received_data.trophies.legend) || '0', true);
    embed.addField(getText("TID_CHESTS_OPENED",object), commas(object.received_data.chests.index) || '0', true);
    embed.addField(getText("TID_LEAGUE_RANK",object), object.received_data.rank || '0', true);
    embed.addField(getText("TID_WINS",object), commas(object.received_data.wins) || '0', true);
    embed.addField(getText("TID_LOSSES",object), commas(object.received_data.losses) || '0', true);
    embed.addField(getText("TID_DRAW",object), commas(object.received_data.draws) || '0', true);
    embed.addField(getText("TID_THREE_CROWN_WINS",object), commas(object.received_data.three_crown_wins) || '0', true);
    embed.addField(getText("TID_WIN_RATIO",object), (object.received_data.wins/object.received_data.losses).toFixed(2) || '0.0', true);
}
function addUpcomingChests(embed,object) {
    let cycle = "";
    for (let i = 0; i < object.received_data.chests.cycle.length; i++) {
        if (i === 1 || i === 0) cycle += " | ";
        if (i === object.received_data.chests.super_magical) cycle += `${client.emojis.find('name','ChestSuperMagical')}`;
        else if (i === object.received_data.chests.legendary) cycle += `${client.emojis.find('name','ChestLegendary')}`;
        else if (i === object.received_data.chests.epic) cycle += `${client.emojis.find('name','ChestEpic')}`;
        else cycle += `${client.emojis.find('name',jsonData.emojis.chests[object.received_data.chests.cycle[i]] || "WiFi")}`;
    }
    embed.addField(getText("TID_UPCOMING_CHESTS",object), cycle || getText("TID_NOT_AVAILABLE",object), true);
}
function addChestsUntil(embed,object){
    let until = "";
    if (object.received_data.chests.super_magical > -1) until += `${client.emojis.find('name','ChestSuperMagical')} ${object.received_data.chests.super_magical} `;
    if (object.received_data.chests.legendary > -1) until += `${client.emojis.find('name','ChestLegendary')} ${object.received_data.chests.legendary} `;
    if (object.received_data.chests.epic > -1) until += `${client.emojis.find('name','ChestEpic')} ${object.received_data.chests.epic} `;
    if (!(object.received_data.chests.super_magical > -1) && !(object.received_data.chests.legendary > -1) && !(object.received_data.chests.epic > -1)) until += "Not Available";
    embed.addField(getText("TID_CHESTS_UNTIL",object), until || getText("TID_NOT_AVAILABLE",object), true);
}
function addPlayerDeck(embed,object) {
    let deck = "";
    for (let i = 0; i < object.received_data.deck.length; i++) {
        deck += `${client.emojis.get(jsonData.emojis.cards[object.received_data.deck[i].name] || jsonData.emojis.cards["Coming Soon"]) || client.emojis.get(jsonData.emojis.wifibars)}${object.received_data.deck[i].level}`;
    }
    embed.addField(getText("TID_BATTLE_DECK",object), deck || getText("TID_NOT_AVAILABLE",object), true);
}
function addClanInfo(embed,object) {
    embed.setDescription(getText("TID_ALLIANCE_DESCRIPTION",object) || '\u200b');
    embed.addField(getText("TID_TOTAL_POINTS",object), `${object.received_data.score} ${getText("TID_TROPHIES",object).toLowerCase()}`, true);
    embed.addField(getText("TID_DONATIONS_WEEK",object), object.received_data.donations || '\u200b', true);
    embed.addField(getText("TID_ALLIANCE_TYPE",object), object.received_data.type || '\u200b', true);
    embed.addField(getText("TID_REQUIRED_TROPHIES",object).replace(':',''), object.received_data.requiredScore || '\u200b', true);
    //embed.addField("Location",region,true); //Numbers? wtf
    embed.addField(getText("TID_GUILD_TAG",object).replace(':',''), `#${object.received_data.tag}`, true);
    embed.addField(getText("TID_MEMBERS",object), `${object.received_data.numberOfMembers}/50`, true);
}
server.on("player_profile",object => {
    delete queue[object.received_data.tag];
    const embed = new Discord.RichEmbed();
    embed.setAuthor(`${object.received_data.username} (#${object.received_data.tag})`, object.received_data.clan.badge_url);
    embed.setColor(jsonData.embed.color);
    embed.setThumbnail(object.received_data.arena_url);
    embed.setFooter(jsonData.embed.footer);
    embed.setDescription(`Testing v3`);//embed.setDescription(`*${jsonData.hints[Math.floor(Math.random() * jsonData.hints.length)]}*`);
    addPlayerInfo(embed,object);
    addPlayerStats(embed,object);
    addUpcomingChests(embed,object)
    addChestsUntil(embed,object);
    addPlayerDeck(embed,object);
    object.message.channel.send({embed});
});
server.on("player_info",object => {
    delete queue[object.received_data.tag];
    const embed = new Discord.RichEmbed();
    embed.setAuthor(`${object.received_data.username} (#${object.received_data.tag})`, object.received_data.clan.badge_url);
    embed.setColor(jsonData.embed.color);
    embed.setThumbnail(object.received_data.arena_url);
    embed.setFooter(jsonData.embed.footer);
    embed.setDescription(`Testing v3`);//embed.setDescription(`*${jsonData.hints[Math.floor(Math.random() * jsonData.hints.length)]}*`);
    addPlayerInfo(embed,object);
    object.message.channel.send({embed});
});
server.on("player_stats",object => {
    delete queue[object.received_data.tag];
    const embed = new Discord.RichEmbed();
    embed.setAuthor(`${object.received_data.username} (#${object.received_data.tag})`, object.received_data.clan.badge_url);
    embed.setColor(jsonData.embed.color);
    embed.setThumbnail(object.received_data.arena_url);
    embed.setFooter(jsonData.embed.footer);
    embed.setDescription(`Testing v3`);//embed.setDescription(`*${jsonData.hints[Math.floor(Math.random() * jsonData.hints.length)]}*`);
    addPlayerStats(embed,object);
    object.message.channel.send({embed});
});
server.on("player_deck",object => {
    delete queue[object.received_data.tag];
    const embed = new Discord.RichEmbed();
    embed.setAuthor(`${object.received_data.username} (#${object.received_data.tag})`, object.received_data.clan.badge_url);
    embed.setColor(jsonData.embed.color);
    embed.setThumbnail(object.received_data.arena_url);
    embed.setFooter(jsonData.embed.footer);
    embed.setDescription(`Testing v3`);//embed.setDescription(`*${jsonData.hints[Math.floor(Math.random() * jsonData.hints.length)]}*`);
    addPlayerDeck(embed,object);
    object.message.channel.send({embed});
});
server.on("player_chests",object => {
    delete queue[object.received_data.tag];
    const embed = new Discord.RichEmbed();
    embed.setAuthor(`${object.received_data.username} (#${object.received_data.tag})`, object.received_data.clan.badge_url);
    embed.setColor(jsonData.embed.color);
    embed.setThumbnail(object.received_data.arena_url);
    embed.setFooter(jsonData.embed.footer);
    embed.setDescription(`Testing v3`);//embed.setDescription(`*${jsonData.hints[Math.floor(Math.random() * jsonData.hints.length)]}*`);
    addUpcomingChests(embed,object);
    addChestsUntil(embed,object)
    object.message.channel.send({embed});
});
server.on("player_cycle",object => {
    delete queue[object.received_data.tag];
    const embed = new Discord.RichEmbed();
    embed.setAuthor(`${object.received_data.username} (#${object.received_data.tag})`, object.received_data.clan.badge_url);
    embed.setColor(jsonData.embed.color);
    embed.setThumbnail(object.received_data.arena_url);
    embed.setFooter(jsonData.embed.footer);
    embed.setDescription(`Testing v3`);//embed.setDescription(`*${jsonData.hints[Math.floor(Math.random() * jsonData.hints.length)]}*`);
    let toggle = savedJson[object.message.author.id].toggle === false ? savedJson[object.message.author.id].toggle : true;
    //Chest cycle
    let cycle = "";
    function checkString(emoji) {
        if ((emoji.toString().length + cycle.length) > 1024) {
            embed.addField('\u200b', cycle || '\u200b', true);
            cycle = "";
            cycle += emoji;
        } else {
            cycle += emoji;
        }
    }
    function getIndex(index) {
        while (index >= 240) {
            index -= 240;
        }
        return index;
    }
    console.log(getIndex(object.received_data.chests.index))
    for (let i = 0; i < 240; i++) {
        if (i === getIndex(object.received_data.chests.index) || i === (getIndex(object.received_data.chests.index) - 1)) cycle += " | ";
        if (i === object.received_data.chests.super_magical) checkString(`${client.emojis.find('name','ChestSuperMagical')}`);
        else if (i === object.received_data.chests.legendary) checkString(`${client.emojis.find('name','ChestLegendary')}`);
        else if (i === object.received_data.chests.epic) checkString(`${client.emojis.find('name','ChestEpic')}`);
        else checkString(`${client.emojis.find('name',jsonData.emojis.chests[getChest(i)] || "WiFi")}`);
    }
    embed.addField('\u200b', cycle || '\u200b', true);
    object.message.author.send({embed});
});
server.on("clan_info",object => {
    delete queue[object.received_data.tag];
    const embed = new Discord.RichEmbed();
    embed.setAuthor(`${object.received_data.name} (#${object.received_data.tag})`);
    embed.setColor(jsonData.embed.color);
    embed.setThumbnail(object.received_data.badge_url || '\u200b');
    embed.setFooter(jsonData.embed.footer);
    addClanInfo(embed,object);
    object.message.channel.send({embed});
})

server.on("error", function(err) {
    console.log('[#' + index + ' !!!] ' + err);
    //setTimeout(connect, settings.reconnectAfterSeconds * 1000)
});
server.on("end", function() {
    clearInterval(pingInterval);
    if (reconnect) {
        console.log('[#%d ---] Connection ended! Reconnecting in %d seconds',
            index, settings.reconnectAfterSeconds);
        connected = false;
        setTimeout(connect, settings.reconnectAfterSeconds * 1000);
    } else { // not used atm actually
        console.log('[#%d ---] Connection ended! Reconnecting was disabled', index);
    }
});

process.on("unhandledRejection", err => {
    console.error("Uncaught Promise Error: \n" + err.stack);
});
