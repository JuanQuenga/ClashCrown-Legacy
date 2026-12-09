var fs = require('fs');
var net = require('net');
var clientS = new net.Socket();

var binary = require('binary');
//var struct = require('jspack').jspack;
var Long = require("long");
var ByteBuffer = require("./util/bytebuffer-sc");

var gatheringPacket = false;
var key = 'fhsd6f86f67rt8fw78fw789we78r9789wer6re';
var nonce = 'nonce';
var fullData2 = "";
var pingInterval;
var emojis = [
    [28000003,"<:Shelly:327101591180017674>"],
    [28000004, "<:Colt:327101588281753600>"],
    [28000010, "<:Bull:327101587766116382>"],
    [28000005, "<:Brock:327101587560464384>"],
    [28000011, "<:Ricochet:327101590974627850>"],
    [28000016, "<:Spike:327101590919970816>"],
    [28000012, "<:Barley:327101587203948545>"],
    [28000006, "<:Jessie:327101588730544139>"],
    [28000007, "<:Nita:327101590416916481>"],
    [28000008, "<:Dynamike:327101588135084043>"],
    [28000009, "<:Primo:327101591037411338>"],
    [28000014, "<:Mortis:327101590571974666>"],
    [28000017, "<:Crow:327101588093272064>"],
    [28000013, "<:Poco:327101591092199424>"],
    [28000015, "<:Bo:327101587598082048>"],
    //280000, "327102224079519744",
    [28000000, "<:Level0:327101588747321345>"],//blue
    [28000001, "<:Level10:327101588713766913>"],//orange
    [28000002, "<:Level20:327101588927676422>"]//purple
];
function getCharacterEmoji(j) {
    for (var i in emojis) {
        if (j === emojis[i][0]) return emojis[i][1];
    }
    return null;
}
var lastChannel;
//static arrays//
var _tagCharacters = ["0", "2", "8", "9", "P", "Y", "L", "Q", "G", "R", "J", "C", "U", "V"];
var BrawlerNames = ["Shelly", "Colt", "Bull", "Brock", "Ricochet", "Spike", "Barley", "Jessie", "Nita", "Dynamike", "El Primo", "Mortis", "Crow", "Poco", "Bo"];
/////////////////

const Discord = require('discord.js');
const client = new Discord.Client();
const authToken = process.env.DISCORD_TOKEN; // redacted
//const authToken = "<redacted>"; - dev i guess
//Stats bot
client.login(authToken);

client.on('ready', () => {
    client.user.setGame("#help");
    console.log(`${client.user.username} has successfully logged in! Current on ${client.guilds.size} servers!`);
    console.log(`Made by Tryso.`);
});
client.on('disconnect', event => {
    console.log(`[NOTICE] Close Event: ${event}`);
    console.log(`[LOG] Attempting to login again...`);
    client.login(authToken).catch(err => {
        console.log(`[ERROR] Error when attempting to login after disconnect.\n${err}`)
    });
});
const embed = new Discord.RichEmbed();
client.on("ready", () => {
    console.log(client.user.id)
    console.log(client.user.id)
    console.log(client.user.id)
    console.log(client.user.id)
    console.log(client.user.id)
})
client.on("message", async message => {
	if (message.content === '#serverinfo'){
embed.setTitle('Serverinfo:')
$embed.setAuthor(`
{message.guild.name}`)
  embed.setColor(0x00AE86)
  embed.setFooter(`${message.guild.id}`)
  embed.setThumbnail(`${message.guild.iconURL}`)
  embed.setTimestamp()
  embed.addField('Created at',
  `${message.guild.creationdate}`)
embed.addField('Region',
`${message.guild.region}`)
embed.addField('Member Count',
`${message.guild.members.size}`)
embed.addField('Channel Count',
`${message.guild.text.channels.size}`)
embed.addField('Roles',
`${message.guild.roles.size}`)
embed.addField('Owner',
`${message.guild.owner}`)

  message.channel.send({embed});
}
else if (message.content === '#svi'){
embed.setTitle('Serverinfo:')
  embed.setAuthor(`${message.guild.name}`)
  embed.setColor(0x00AE86)
  embed.setFooter(`${message.guild.id}`)
  embed.setThumbnail(`${message.guild.iconURL()}`)
  embed.setTimestamp()
  embed.addField('Created at',
  `${message.guild.createdAt}`)
embed.addField('Region',
`${message.guild.region}`)
embed.addField('Member Count',
`${message.guild.members.size}`)
embed.addField('Channel Count',
`${message.guild.channels.size}`)
embed.addField('Roles',
`${message.guild.roles.size}`)
embed.addField('Owner',
`${message.guild.owner}`)

  message.channel.send({embed});
};
    if (!message.content.startsWith("#")) return;
    let command = message.content.split(" ")[0].replace("#", "").toLowerCase();
    let getRawData = message.content.split(" ")[2] === "true" ? message.content.split(" ")[2] : null;
    if (command === "invite") {
        message.channel.sendMessage(`Here is the link to add me to your server!\n<https://discordapp.com/oauth2/authorize?permissions=278528&scope=bot&client_id=${client.user.id}>`);
    }
	if (command === "profile") {
            //if (!savedJson[message.author.id]) return message.channel.sendMessage("Please save your player tag to use this feature.\n```\n#save #TAG\n```");
            //Fetch saved tag
            let tag = null;
            /*if (!message.content.split(" ")[1]) {
                if (!savedJson[message.author.id]) return message.channel.sendMessage("Hmmm, you don't seem to have a tag saved to your discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.author.id].user;
            }
            if (message.mentions.users.first()) {
                if (!savedJson[message.mentions.users.first().id]) return message.channel.sendMessage("Hmmm, that person doesn't seem to have a tag saved to their discord profile.\n```\n#save #TAG\n```");
                tag = savedJson[message.mentions.users.first().id].user;
            }*/
            tag = !tag ? message.content.split(" ")[1].toUpperCase().replace("#", "").replace(/O/g, '0') : tag;
            //Check if a tag is valid
            if (!checkTag(tag, message)) return; //Response is sent inside checkTag()
            //if (queue[tag]) return message.channel.sendMessage("That tag is already in queue. Try again in a moment.");
            //Convert tag to high and low id's
            var tagIDHigh = IdsFromTag(tag).hi;
            var tagIDLow = IdsFromTag(tag).lo;
            //Add to queue before requesting player info
            /*queue[tag] = {
                received_data: false,
                request:"player_profile",
                raw: false,
                message: message
            }*/
			//console.log(tag);
			lastChannel = message.channel;
			message.channel.send(`#${tag}`);
            //Send request to game.clashroyaleapp.com
			sendVisitHome(tagIDHigh,tagIDLow);
            /*sendMessage({
                'messageType': EMsg.VisitHome,
                'decoded': {
                    accountID: Long.fromValue({
                        low: tagIDLow,
                        high: tagIDHigh,
                        unsigned: false
                    })
                }
            });*/
            /*client.setTimeout(() => {
                if (queue[tag]) {
                    delete queue[tag];
                    message.reply("I was unable to fetch player information for that tag.");
                }
				console.log("I was unable to fetch player information for that tag.");
            },2500);*/
        }
});



var SPContent = "";
//SPContent += writeInt(0);//playerID
//SPContent += writeInt(0);//playerID
//SPContent += writeInt(0);//token
SPContent += writeInt(0);//playerID
SPContent += writeInt(285898);//playerID
SPContent += writeString(process.env.BS_PASS_TOKEN);//token (redacted)
SPContent += writeInt(1);//version 1.1746.1
SPContent += writeInt(0);
SPContent += writeInt(1756);//version 1.1746.1
SPContent += writeString("1dbd070fb92fac2fc570a5e2e97a6ba90a746486");//"0b31fcc9fc1a3d762e019cd63f2ab03b91f8500e");//fingerprint
SPContent += writeInt(0);
SPContent += writeInt(0);
SPContent += "ffffffff";
SPContent += writeInt(0);
SPContent += "00";
SPContent += writeInt(0);//language
SPContent += writeInt(0);
SPContent += writeInt(0);//os version
SPContent += writeInt(0);
SPContent += writeInt(0);
SPContent += writeInt(0);
SPContent += "0001";
SPContent += "ffffffff";
SPContent += "ffffffff";
SPContent += writeInt(0);
SPContent += writeInt(0);
SPContent += writeInt(0);
SPContent += writeInt(0);
SPContent += writeInt(0);
SPContent += "0000";
var SEND_Packet = makePacket(10101,SPContent);
console.log("SPC: "+SPContent);
var initPacket = new Buffer(SEND_Packet, "hex");

/*var vars = binary.parse(initPacket)
    .word16bu('packetId')
    .word8('packetSize')
    .word16bu('packetSize')
    .word16bu('packetVer')
    .word32bu('a')
    .word32bu('b')
    .word32bu('c')
    .word32bu('d')
    .word32bu('e')
    .word32bu('f')
    .tap(function (vars) {
        if (vars.f != 4294967295) {
            stringSize = vars.f;
        } else {
            stringSize = 0;
        }
    })
    .buffer('masterhash', stringSize)
    .word32bu('h')
    .word32bu('i')
    .vars
;

console.dir(vars);*/

/*var test = Long.fromValue({
                        low: 1,
                        high: 20036,
                        unsigned: false
                    });
console.log(test.toString(16));
//4e4400000001
console.log(writeInt(1));
console.log(writeInt(20036));*/


/*
 * game.brawlstarsgame.com
 */

clientS.connect(9339, 'game.brawlstarsgame.com', function() {
	console.log('Connected');
	clientS.write(initPacket);
});

clientS.on('data', function(data) {
    console.log("Parsing New");
	//parseRawPacket(data);
	readBufferAndAdd(data.toString('hex'));
});

clientS.on('close', function() {
	console.log('Connection closed');
	clearInterval(pingInterval);
});

/*
function packet20103(data) {
    var packetData = binary.parse(data)
        .word8('a')
        .word32bu('b')
        .tap(function (vars) {
            if (vars.b != 4294967295) {
                stringSize = vars.b;
            } else {
                stringSize = 0;
            }
        })
        .buffer('fingerprint', stringSize)
        .word32bu('c')
        .tap(function (vars) {
            if (vars.c != 4294967295) {
                stringSize = vars.c;
            } else {
                stringSize = 0;
            }
        })
        .buffer('d', stringSize)
        .word32bu('e')
        .tap(function (vars) {
            if (vars.e != 4294967295) {
                stringSize = vars.e;
            } else {
                stringSize = 0;
            }
        })
        .buffer('CDN_URL', stringSize)
        .word32bu('f')
        .tap(function (vars) {
            if (vars.f != 4294967295) {
                stringSize = vars.f;
            } else {
                stringSize = 0;
            }
        })
        .buffer('g', stringSize)
        .word32bu('h')
        .tap(function (vars) {
            if (vars.h != 4294967295) {
                stringSize = vars.h;
            } else {
                stringSize = 0;
            }
        })
        .buffer('i', stringSize)
        .vars
    ;
    console.log(packetData);
    //console.log(packetData.fingerprint.toString());
    console.log(packetData.CDN_URL.toString());
    var fingerprintData = JSON.parse(packetData.fingerprint.toString());
    console.log(fingerprintData.version + "-" + fingerprintData.sha);
    fs.writeFile("fingerprint-" + fingerprintData.version + "-" + fingerprintData.sha + ".json", packetData.fingerprint.toString(), function(err) { if(err) return console.log(err); });
}*/

//--[FUNCTIONS]-------
var tempDataBuffer = "";
function readBufferAndAdd(dataAdd) {
    /*if (tempDataBuffer) {
        console.log("DATAbuf");
    } else {
        console.log("DATAbuf:" + tempDataBuffer);
    }*/
    //console.log("buffer: "+tempDataBuffer + " ln: "+tempDataBuffer.length);
    if (dataAdd) {
        tempDataBuffer += dataAdd;
    }
    //console.log("buffer: "+tempDataBuffer + " ln: "+tempDataBuffer.length);
    if (tempDataBuffer.length === 0) {
        //console.log("DATAbuf");
    } else {
        dataHex = tempDataBuffer;
        var packetID = dataHex.slice(0, 4); //4
        var packetIDInt = hexstringToNumberstring(packetID);
        var packetLength = dataHex.slice(4, 10); //6
        var packetLengthInt = hexstringToNumberstring(packetLength);
        var packetUnk = dataHex.slice(10, 12); //2
        var packetVersion = dataHex.slice(12, 14); //2
        var packetEnd = (Number(14) + Number(packetLengthInt) * 2);
        var packetData = dataHex.slice(14, packetEnd);
        console.log('pli: ' + packetLengthInt + ' -> tdbl: '+tempDataBuffer.length);
        if (packetLengthInt > (tempDataBuffer.length - 14)/2) {
            //console.log("error");
        } else {
            tempDataBuffer = tempDataBuffer.slice(packetEnd);
            if(packetIDInt>=20000){
              //console.log("server");
			  packetDataDec = rc4dec(key, nonce, packetData);
            }else{
              //console.log("client");
			  packetDataDec = rc4enc(key, nonce, packetData);
            }
            console.log('Packet ID: ' + packetID + ' -> int: ' + packetIDInt);
            console.log('Packet Size: ' + packetLength + ' -> int: ' + packetLengthInt);
            console.log('Packet Unk: ' + packetUnk);
            console.log('Packet Version: ' + packetVersion);
            console.log('Packet Data: ' + packetDataDec);
			if(packetIDInt == 20104){
				pingInterval = setInterval(() => {
                    var SEND_Packet2 = makePacket(10108,"");
					var initPacket2 = new Buffer(SEND_Packet2, "hex");
					clientS.write(initPacket2);
					readBufferAndAdd("");
                }, 5000);
			}
			if(packetIDInt == 24113){
				//visited home data
				var reader = ByteBuffer.fromBinary(new Buffer(packetDataDec,"hex"));
				//console.log(reader);
				/*var playerID = Long.fromValue({
                    high: reader.readRrsInt32(),
                    low: reader.readRrsInt32(),
                    unsigned: false
                });
                console.log(playerID.toString(16));*/
				var playerIDH = reader.readRrsInt32();
				var playerIDL = reader.readRrsInt32();
                var playerName = reader.readIString();
                console.log(playerName);
                var unk = reader.readByte();
                var listCountBrawlers = reader.readByte();
				console.log("#listBrawl: "+listCountBrawlers);
				//listCountBrawlers = 1;
				var listBrawlers1 = [];

                for (var i = 0; i < listCountBrawlers; i++) {
                        var ItemTagType = reader.readRrsInt32();
							console.log("ITT: "+ItemTagType);
                        var ItemNr = reader.readRrsInt32();
						var BrawlerName = BrawlerNames[ItemNr];
							console.log("INr: "+ItemNr+" - "+BrawlerName);
						var BrawlerIcon = emojis[ItemNr][1]//picEmojis[0];//ItemNr];
                        //var ItemValue = reader.readRrsInt32();
						var ItemValue = reader.readByte();
						if(ItemValue > 0 ){reader.readByte();}
							console.log("IV: "+ItemValue);
                        var Trophies = reader.readRrsInt32();
							console.log("T: "+Trophies);
                        var HighestTrophies = reader.readRrsInt32();//???
							console.log("HT: "+HighestTrophies);
                        var Level = reader.readRrsInt32();
							console.log("Lvl: "+Level);
                        listBrawlers1.push({
                            TagType: ItemTagType,
                            Nr: ItemNr,
                            Name: BrawlerName,
                            Icon: BrawlerIcon,
                            Value: ItemValue,
                            Trophies: Trophies,
                            HighestTrophies: HighestTrophies,
                            Level: Level
                        });
                }
                var listCountValues = reader.readByte();
				console.log("#listVal: "+listCountValues);
				var listValues1 = [];
                for (var i = 0; i < listCountValues; i++) {
                        var ItemNr = reader.readRrsInt32();
						console.log("INr: "+ItemNr);
                        var ItemValue = reader.readRrsInt32();
						console.log("IV: "+ItemValue);
                        listValues1.push({
                            Nr: ItemNr,
                            Value: ItemValue
                        });
                }
				//reader.readRrsInt32();
				/*lastChannel.send(`Name: ${playerName}`);

				lastChannel.send(`Brawlers: ${listCountBrawlers}/15`);
                for (var i = 0; i < listBrawlers1.length; i++) {
					var brawler = listBrawlers1[i];
                    var bName = brawler.Name;
					var bLvl = brawler.Level;
                    var bTrop = brawler.Trophies;
				    lastChannel.send(`      - ${bName}(${bLvl}): Trophies = ${bTrop}`);
				}
				var itemCategories = ["nothing","Victories","Exp","Trophies","Highest Trophies","Brawlers","?","Player Icon","Survival victories"];
				//lastChannel.send(`Brawlers: ${listCountBrawlers}/15`);
                for (var i = 0; i < listValues1.length; i++) {
					var item = listValues1[i];
                    var iNr = item.Nr;
					var iVal = item.Value;
				    lastChannel.send(`      - ${itemCategories[iNr]}: ${iVal}`);
				}*/
				/*lastChannel.sendMessage(`
				Name: ${playerName};
				Unlocked Brawlers: ${listCountBrawlers}; `
				for (var i = 0; i < listBrawlers1.length; i++) { var brawler = listBrawlers1[i];
				var bName = brawler.Name;
				var bLvl = brawler.Level;
				var bTrop = brawler.Trophies;
				`{bName}({bLvl}): Trophies = {bTrop}`);*/
				var playerTag  = TagFromIds(playerIDH, playerIDL);
				const embed = new Discord.RichEmbed();
    embed.setAuthor(`${playerName} (#${playerTag})`);
    embed.setColor(0x7f7fff);
    embed.setThumbnail("https://pbs.twimg.com/profile_images/875665708146937856/vdagZX_o_bigger.jpg");
    embed.setFooter('Developed by Tryso');
    embed.setDescription(`*This is currently in development. A public invite link will be given out once a stable version has been made.*`);
	var itemCategories = ["nothing","Victories","Exp","Trophies","Highest Trophies","Brawlers","?","Player Icon","Survival victories"];
    for (var i = 0; i < listValues1.length; i++) {
		var item = listValues1[i];
        var iNr = item.Nr;
		var iVal = item.Value;
		if(iNr == 7){
			//iVal = picEmojis[iVal];
            iVal = getCharacterEmoji(iVal);
		}
		//lastChannel.send(`      - ${itemCategories[iNr]}: ${iVal}`);
		embed.addField(`${itemCategories[iNr]}`, `${iVal}`, true);
	}
    embed.addField("Unlocked Brawlers", `${listCountBrawlers}/15`, false);
	var bNameList = "";
	//var bLvlList = "";
	var bTropList = "";
	for (var i = 0; i < listBrawlers1.length; i++) {
		var brawler = listBrawlers1[i];
		var bName = brawler.Name;
		var bIcon = brawler.Icon;
		//bNameList += bName+"\n";
		var bLvl = brawler.Level;
		bNameList += bIcon+bName+"("+bLvl+")\n";
		//var bLvl = brawler.Level;
		//bLvlList += bLvl+"\n";
		var bTrop = brawler.Trophies;
		bTropList += bTrop+"\n";
	}
    embed.addField("Brawler", `${bNameList}`, true);
    //embed.addField("Level", `${bLvlList}`, true);
    embed.addField("Trophies", `${bTropList}`, true);
    lastChannel.send({embed});

			}
			if(packetIDInt == 24111){
				//new event(s)
				lastChannel.send(`New Event(s)!`);
			}
			if(packetIDInt == 24399){
				//sendVisitHome(high,low)
			}
        }
        //console.log("buffer: "+tempDataBuffer + " ln: "+tempDataBuffer.length);
        console.log(" ");
    }
}
//
function sendVisitHome(high,low){
	console.log("VHD-----------------------------------");
	var SPContent2 = "";
	SPContent2 += writeInt(high);
	SPContent2 += writeInt(low);
	var SEND_Packet2 = makePacket(14113,SPContent2);
	console.log("SPC: "+SPContent2);
	var initPacket2 = new Buffer(SEND_Packet2, "hex");
	clientS.write(initPacket2);
}
//
function hexstringToNumberstring(hexstring) {
    var newdata = Number('0x' + hexstring).toString(10);
    return newdata;
}
//HARM func-----------
function checkTag(tag, message) {
    var validCharacters = "0289PYLQGRJCUV".split('');
    for (var i = 0; i < tag.length; i++) {
        if (!validCharacters.includes(tag[i])) {
            var response = "Hashtags should only contain these characters: " + "\n";
            response += "**Numbers:** 0, 2, 8, 9 " + "\n";
            response += "**Letters:** P, Y, L, Q, G, R, J, C, U, V " + "\n";
            message.channel.sendMessage(response);
            return false;
        }
    }
    return true;
}
//--------------------
function TagFromIds(highId, lowId) {
    var ret = "";
    var id = (lowId << 8) + highId;
    //console.log(id+"-0");
    id = id >>> 0;
    while (id > 0) {
        //console.log(id+"-1");
        var rem = Math.floor(id % _tagCharacters.length);
        //console.log(rem+"-2");
        ret = _tagCharacters[rem] + ret;
        id -= rem;
        id /= _tagCharacters.length;
    }
    return ret;
}

function IdsFromTag(tag) {
    var id = 0;
    for (var i = 0; i < tag.length; i++) {
        var character = tag[i];
        var charIndex = _tagCharacters.indexOf(character);

        if (charIndex == -1)
            return;
        //    throw new ArgumentException("Tag not a valid tag.");

        id *= _tagCharacters.length;
        id += charIndex;
    }

    var high = id % 256;
    var low = (id - high) >>> 8;

    return {
        hi: high,
        lo: low
    };
}
//--------------------
Object.prototype.keyAt = function(obj, index) {
    var i = 0;
    for (var key in obj) {
        console.log(`KEY: ${key}    | I: ${i}`)
        if (index === i) {
            console.log(`\n\n - FOUND - ${i} - ${key}\n\n`)
            return key;
        }
        i += 1;
    }
};
function getValObj(obj,index){
var key = Object.keyAt(obj, index);
var val = obj[key];
return val;
}
//--------------------
function readData(hexData,size){
	var newdata = hexData.slice(offset,offset+size);
	offset = offset+size;
	return newdata;
}
function readString(data,lengthsize=8){
	var Length = parseInt(readData(data,lengthsize),16)*2;
	var StringS = "";
	if(Length == 4294967295){
		StringS = "ffffffff";
	}else if(Length === 0){
		StringS = "00000000";
	}
	else{
		StringS = readData(data,Length);
	}
	//return StringS
	//var StringSB = new Buffer(StringS, 'hex');
	//return StringSB.toString();
	return new Buffer(new Buffer(StringS, 'hex'), 'binary');
}

function writeInt(IntContent){
	var mHexInt = IntContent.toString(16);
	mHexInt = zeroPad(mHexInt,8);
	return mHexInt;
}
function writeLong(IntContent){
	var mHexInt = IntContent.toString(16);
	mHexInt = zeroPad(mHexInt,16);
	return mHexInt;
}

function writeString(stringContent){
	var mStringFull = "";
	if(stringContent == ""){
		mStringFull = "00000000"
	}
	if(stringContent == null){
		mStringFull = "ffffffff"
	}
	else{
	var mHexString = new Buffer(new Buffer(stringContent, 'binary'), 'hex').toString('hex');//toHex(stringContent);
	var mHexStringLength = mHexString.length/2;
	mHexStringLength = zeroPad(mHexStringLength.toString(16),8);
		mStringFull = mHexStringLength+mHexString;
	}
	return mStringFull;
}

function toHex(str) {
	var hex = '';
	for(var i=0;i<str.length;i++) {
		hex += ''+str.charCodeAt(i).toString(16);
	}
	return hex;
}

function makePacket(packetID,packetContent,enc=0){
	var mPacketID = packetID.toString(16);
	//console.log(mPacketID);
	var mPacketContent = packetContent;
	var mPacketLength = mPacketContent.length/2;
	mPacketLength = zeroPad(mPacketLength.toString(16),6);
	//if(enc){}
	mPacketContent = rc4enc(key,nonce,mPacketContent);
	var mPacketFull = mPacketID+mPacketLength+"0000"+mPacketContent;
	console.log(mPacketFull);
	//var mPacketFullB = new Buffer(mPacketFull, 'hex');
	return new Buffer(new Buffer(mPacketFull, 'hex'), 'binary');
}
function zeroPad(num, places) {
  var zero = places - num.toString().length + 1;
  return Array(+(zero > 0 && zero)).join("0") + num;
}
var fullData = "";
function rc4dec(key,nonce,data){
	var newData = new Buffer(new Buffer(data, 'hex'), 'binary').toString('binary');
	var oldDataLength = fullData.length;
	fullData += newData;
	//console.log(newData);
	var packetDataDec = rc4(key+nonce,key+nonce+fullData);
	var packetDataDecSplit = new Buffer(new Buffer(packetDataDec, 'binary'), 'hex').toString('hex').slice(18+68+(oldDataLength*2));
	return packetDataDecSplit;
}
function rc4enc(key,nonce,data){
	var newData = new Buffer(new Buffer(data, 'hex'), 'binary').toString('binary');
	var oldDataLength = fullData2.length;
	fullData2 += newData;
	//console.log(newData);
	var packetDataDec = rc4(key+nonce,key+nonce+fullData2);
	var packetDataDecSplit = new Buffer(new Buffer(packetDataDec, 'binary'), 'hex').toString('hex').slice(18+68+(oldDataLength*2));
	return packetDataDecSplit;
}
/*
 * RC4 symmetric cipher encryption/decryption
 *
 * @license Public Domain
 * @param string key - secret key for encryption/decryption
 * @param string str - string to be encrypted/decrypted
 * @return string
 */
function rc4(key, str) {
	var s = [], j = 0, x, res = '';
	for (var i = 0; i < 256; i++) {
		s[i] = i;
	}
	for (i = 0; i < 256; i++) {
		j = (j + s[i] + key.charCodeAt(i % key.length)) % 256;
		x = s[i];
		s[i] = s[j];
		s[j] = x;
	}
	i = 0;
	j = 0;
	for (var y = 0; y < str.length; y++) {
		i = (i + 1) % 256;
		j = (j + s[i]) % 256;
		x = s[i];
		s[i] = s[j];
		s[j] = x;
		res += String.fromCharCode(str.charCodeAt(y) ^ s[(s[i] + s[j]) % 256]);
	}
	return res;
}
