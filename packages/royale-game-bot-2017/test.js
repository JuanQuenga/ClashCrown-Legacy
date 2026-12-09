"use strict";
const EventEmitter = require('events').EventEmitter;

var util = require('util');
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

class Client extends EventEmitter{
    constructor(executor){
        super();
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
                    server.emit("ServerHello",bot);
                }
                if (message.messageType == EMsg.LoginOk) {
                    pingInterval = setInterval(() => {
                        bot.ping = new Date().getTime();
                        sendMessage({
                            'messageType': EMsg.KeepAlive,
                            'decoded': {}
                        });
                    }, 5000);
                    server.emit("LoginOk",bot);
                }
                if (message.messageType == EMsg.LoginFailed) {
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
                    server.emit("LoginFailed",code);
                    server.end();
                }
                if (message.messageType == EMsg.KeepAliveOk) {
                    sendMessage({
                        'messageType': EMsg.ClientCapabilities,
                        'decoded': {
                            ping: new Date().getTime() - bot.ping,
                            connectionInterface: "eth1"
                        }
                    });
                }
                if (message.messageType == EMsg.Disconnected) {
                    if (message.decoded.reason = 1) {
                        console.log('[#%d ---] Someone else connected to this account!', index);
                    }
                    console.log('[#%d ---] Closing connection and reconnecting!', index);
                    server.end();
                }
                if (message.messageType == EMsg.OwnHomeData) {
                    if (!connectionStartTime) {
                        connectionStartTime = new Date().getTime();
                    }
                }
                if (message.messageType == EMsg.OutOfSync) {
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

                if (message.messageType == EMsg.VisitedHomeData) {
                    server.emit("VisitedHomeData",message);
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
                    server.emit("AllianceData",data);
                }
            });
        });
    }
    eventTest(){
        this.emit("event");
    }
    login(account){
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
            server.on("LoginOk", (bot) => resolve('Success'));
            server.on("LoginFailed", (code) => reject(code));
        });

    }
    visitHome(tag){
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
            server.on("VisitedHomeData", message => resolve(message));
        });
    }
    askForAllianceData(tag){
        return new Promise((resolve, reject) => {
            var response = "Hashtags should only contain these characters: " + "\n";
            response += "**Numbers:** 0, 2, 8, 9 " + "\n";
            response += "**Letters:** P, Y, L, Q, G, R, J, C, U, V " + "\n";
            if (!checkTag(tag)) reject(response);
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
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
            server.on("AllianceData", message => resolve(message));
        });
    }
}
const client = new Client();
var account = {
    "high": 38,
    "low": 13994510,
    "token": "<redacted pass token>"
};
client.login(account).then(status => {
    client.askForAllianceData("2QQVV0").then(message => {
        console.log(`Clan Name: ${message.name}`);
    });
});
