const fs = require('fs');
const csv = require ('fast-csv');
let cardsArray = [];
let hexArray = [];
let hexNumbers = [26,27,28];
let cardFiles = ['spells_characters.csv','spells_buildings.csv','spells_other.csv'];
let textFile = 'texts-2.csv';
var count = 0;
let parsed = 0;
var textData = [];
let jsonPath = './data.json';
let textsPath = './texts.json'
let json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
let texts = JSON.parse(fs.readFileSync(textsPath, 'utf8'));
function updateJsonSync(filePath, json) {
    fs.writeFileSync(filePath, JSON.stringify(json, null, "\t"), 'utf8');
}
function parseData(i) {
    return new Promise((resolve, reject) => {
        var stream = fs.createReadStream(cardFiles[i]);
        let tempCount = 0;
        var csvStream = csv()
            .on("data", function(data){
                if (count >= 2) {
                    hexArray.push((hexNumbers[parsed] * 1000000) + tempCount);
                    cardsArray.push(data[38]);
                    tempCount += 1;
                }
                count += 1;
            })
            .on("end", function(){
                parsed += 1;
                count = 0;
                resolve(cardsArray);
            });
        stream.pipe(csvStream);
    });
}
function parseText() {
    return new Promise((resolve, reject) => {
        var stream = fs.createReadStream(textFile);
        var csvStream = csv()
            .on("data", function(data){
                textData.push(data);
            })
            .on("end", function(){
                resolve(textData);
            });
        stream.pipe(csvStream);
    });
}
async function parseFiles() {
    json.cards.numbers = {}
    json.cards.ids = {};
    for (let i in cardFiles) {
        await parseData(i);
    }
    await parseText();
    for (let i=0;i<cardsArray.length;i+=1) {
        let found = null;
        for (let thing of textData) {
            if (thing[0] !== cardsArray[i]) continue;
            found = thing[0];
        }
        if (found) json.cards.numbers[i] = found;
        else json.cards.numbers[i] = cardsArray[i];
    }
    for (let card in json.cards.numbers) {
        json.cards.ids[hexArray[card]] = json.cards.numbers[card];
    }
    for (let card in json.emojis.cards) {
        let found = null;
        for (let thing of textData) {
            if (!thing[0].startsWith('TID_SPELL_')) continue;
            if (thing[1] !== card) continue;
            found = thing[0];
        }
        if (found) {
            json.emojis.cards[found] = json.emojis.cards[card];
            delete json.emojis.cards[card];
        }
    }
    for (let thing of textData) {
        let key = thing.splice(0,1);
        texts[key] = thing;
    }

    updateJsonSync(jsonPath,json);
    //updateJsonSync(textsPath,texts);
}
parseFiles();
