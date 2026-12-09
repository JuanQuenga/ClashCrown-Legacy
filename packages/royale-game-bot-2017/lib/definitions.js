'use strict';

const fs = require('fs');
const zlib = require('zlib');

var Long = require("long");
var ByteBuffer = require("../util/bytebuffer-sc");
var EMsg = require('../enums/emsg');

class Definitions {

    constructor(options) {
        var self = this;

        self.definitions = [];
        self.components = [];
        self.options = options;

        ['client', 'server', 'component'].forEach(function (folder) {
            fs.readdir('./node_modules/cr-messages/' + folder, (err, files) => {
                console.time('[## ###] Loaded ' + folder + ' definitions in');
                if (err) {
                    console.log('error opening node-modules/cr-messages/' + folder + ': ' + err);
                    process.exit(1);
                }

                files.forEach(file => {
                    if (self.options.verbose) {
                        console.log('loading ' + folder + '/' + file + '...');
                    }

                    var json = JSON.parse(fs.readFileSync('./node_modules/cr-messages/' + folder + '/' + file, 'utf8'));

                    if (json.id) {
                        self.definitions[json.id] = json;
                    } else {
                        self.components[json.name] = json;

                        if (json.extensions) {
                            var extensions = [];

                            for (var key in json.extensions) {
                                extensions[json.extensions[key].id] = json.extensions[key];
                            }

                            self.components[json.name].extensions = extensions;
                        }
                    }
                });

                console.timeEnd('[## ###] Loaded ' + folder + ' definitions in');
            });
        });
    }

    decode_fields(reader, fields, bIndex) {
        var decoded = {};

        fields.forEach((field, index) => {
            var fieldType = field.type.substring(0); // creates a clone without reference

            if (!field.name) {
                field.name = "unknown_" + index;
            }

            if (fieldType.includes('?')) {
                if (Boolean(reader.readByte())) {
                    fieldType = fieldType.substring(1);
                } else {
                    reader.offset--; // we only peeked, multiple bools can be mixed together
                    decoded[field.name] = false;
                    return;
                }
            }

            if (fieldType.includes('[')) {
                var n = fieldType.substring(fieldType.indexOf('[') + 1, fieldType.indexOf(']'));
                fieldType = fieldType.substring(0, fieldType.indexOf('['));

                // if n is specified, then we use it, otherwise we need to read how big the array is
                // may need to implement lenghtType, but seems unecessary, they are all RRSINT32 afaik
                if (n === '') {
                    if (field.lengthType && field.lengthType == 'INT') {
                        n = reader.readInt32();
                    } else {
                        n = reader.readRrsInt32();
                    }
                } else {
                    n = parseInt(n);
                }

                decoded[field.name] = [];

                for (var i = 0; i < n; i++) {
                    decoded[field.name][i] = this.decode_field(reader, fieldType, field);
                }
            } else {
                decoded[field.name] = this.decode_field(reader, fieldType, field);
            }
        });

        return decoded;
    }

    decode_field(reader, fieldType, field, bIndex) {
        // console.log("Reading field named " + field.name + " of type: " + fieldType);
        var decoded;

        if (fieldType == 'BYTE') {
            decoded = reader.readByte();
        } else if (fieldType == 'SHORT') {
            decoded = reader.readInt16();
        } else if (fieldType == 'BOOLEAN') {
            decoded = Boolean(reader.readByte());
        } else if (fieldType == 'INT') {
            decoded = reader.readInt32();
        } else if (fieldType == 'INT32') {
            decoded = reader.readVarint32();
        } else if (fieldType == 'RRSINT32') {
            decoded = reader.readRrsInt32();
        } else if (fieldType == 'RRSLONG') {
            decoded = Long.fromValue({high: reader.readRrsInt32(), low: reader.readRrsInt32(), unsigned: false});
        } else if (fieldType == 'LONG') {
            decoded = reader.readInt64();
        } else if (fieldType == 'STRING') {
            decoded = reader.readIString();
        } else if (fieldType == 'BITSET') {
            var bits = reader.readByte();

            decoded = [
                !!(bits & 0x01),
                !!(bits & 0x02),
                !!(bits & 0x04),
                !!(bits & 0x08),
                !!(bits & 0x10),
                !!(bits & 0x20),
                !!(bits & 0x40),
                !!(bits & 0x80)
            ];

            if (field.bit) {
                decoded = decoded[field.bit];
            }

            if (field.peek === true) {
                reader.offset--;
            }
        } else if (fieldType == 'SCID') {
            var hi = reader.readRrsInt32();
            var lo;
            if (hi) {
                lo = reader.readRrsInt32();
                decoded = hi * 1000000 + lo;
            } else {
                decoded = 0;
            }
        } else if (fieldType == 'ZIP_STRING') {
            var len = reader.readInt32() - 4; // it's prefixed with a INT32 of the unzipped length

            reader.LE(); // switch to little endian
            var zlength = reader.readInt32();
            reader.BE(); // switch back to big endian

            if (reader.remaining() >= len) {
                decoded = zlib.unzipSync(reader.slice(reader.offset, reader.offset + len).toBuffer()).toString();
                reader.offset = reader.offset + len;
            } else {
                decoded = false;
                console.log('Insufficient data to unzip field.');
            }
        } else if (fieldType == 'IGNORE') {
            decoded = reader.remaining() + ' bytes have been ignored.';
            reader.offset = reader.limit;
        } else if (this.components[fieldType]) {
            decoded = this.decode_fields(reader, this.components[fieldType].fields);
            if (this.components[fieldType].extensions !== undefined) {

                if (decoded.id !== undefined) {
                    var extensionDef = this.components[fieldType].extensions.find(function (extension) {
                        if (extension) {
                            return extension.id == decoded.id;
                        } else {
                            return 0;
                        }
                    });

                    if (extensionDef) {
                        decoded.payload = this.decode_fields(reader, extensionDef.fields);
                    } else {
                        console.warn('Error: Extensions of field type ' + fieldType + ' with id ' + decoded.id + ' is missing. (' + field.name + ').');
                        return false;
                    }
                } else {
                    console.trace('[#%d !!!] Missing id for component %s (%s)', bIndex, fieldType, field.name);
                    return false;
                }
            }
        } else {
            console.error('Error: field type ' + fieldType + ' does not exist. (' + field.name + '). Exiting.');
            process.exit(1);
        }

        // console.log(decoded);
        return decoded;
    }

    decode(message, bIndex) {
        var reader = ByteBuffer.fromBinary(message.decrypted);

        if (this.definitions[message.messageType]) {
            message.decoded = {};

            if (this.definitions[message.messageType].fields && this.definitions[message.messageType].fields.length) {
                message.decoded = this.decode_fields(reader, this.definitions[message.messageType].fields, bIndex);
            }

            if (reader.remaining() && this.options.verbose) {
                console.warn(reader.remaining() + ' bytes remaining...');
                reader.printDebug();
            }
        } else {
            console.warn('[#%d ???] Missing definition for %s [%d]',
                bIndex, (EMsg[message.messageType] ? EMsg[message.messageType] : "???"), message.messageType);
            if (this.options.verbose) {
                reader.printDebug();
            }
        }
    }

    encode_field(writer, fieldType, field, value, bIndex) {
        if (fieldType == 'BYTE') {
            writer.writeByte(value);
        } else if (fieldType == 'SHORT') {
            writer.writeInt16(value);
        } else if (fieldType == 'BOOLEAN') {
            writer.readByte(value);
        } else if (fieldType == 'INT') {
            writer.writeInt32(value);
        } else if (fieldType == 'INT32') {
            writer.writeVarint32(value);
        } else if (fieldType == 'RRSINT32') {
            if (value == 0) {
                writer.writeByte(0)
            } else {
                writer.writeRrsInt32(value);
            }
        } else if (fieldType == 'RRSLONG') {
            writer.writeRrsInt32(value.high);
            writer.writeRrsInt32(value.low);
        } else if (fieldType == 'LONG') {
            writer.writeInt64(value);
        } else if (fieldType == 'STRING') {
            writer.writeIString(value);
        } else if (this.components[fieldType]) {
            this.encode_fields(writer, this.components[fieldType].fields, value, bIndex);
            if (this.components[fieldType].extensions !== undefined) {
                if (value.id !== undefined) {
                    var extensionDef = this.components[fieldType].extensions.find(function (extension) {
                        if (extension) {
                            return extension.id == value.id;
                        } else {
                            return 0;
                        }
                    });

                    if (extensionDef) {
                        this.encode_fields(writer, extensionDef.fields, value.payload, bIndex);
                    } else {
                        console.trace('[#%d !!!] Extension of field type %s with id %d is missing (%s)',
                            bIndex, fieldType, decoded.id, field.name);
                        return false;
                    }
                } else {
                    console.trace('[#%d !!!] Missing id for component %s (%s)', bIndex, fieldType, field.name);
                    return false;
                }
            }
        } else {
            console.warn("[#%d !!!] Unknown field type: %s", bIndex, fieldType)
        }
        // I need to add the rest of types here
        // console.log("Writing value: " + value)
    }

    encode_fields(writer, fields, decoded, bIndex) {
        var entries = Object.entries(decoded);
        fields.forEach((field, index) => {
            var fieldType = field.type.substring(0); // creates a clone without reference

            if (!field.name) {
                field.name = "unknown_" + index;
            }

            for (var j = 0; j < entries.length; j++) {
                var ent = entries[j];
                if (ent[0] === field.name) {
                    var val = ent[1];
                    break;
                }
            }

            if (fieldType.includes('?')) {
                if (val === 'undefined') {
                    writer.writeByte(0);
                    return;
                } else {
                    fieldType = fieldType.substring(1);
                    writer.writeByte(1);
                    // reader.offset--;
                }
            }

            if (fieldType.includes('[')) {
                var n = fieldType.substring(fieldType.indexOf('[') + 1, fieldType.indexOf(']'));
                fieldType = fieldType.substring(0, fieldType.indexOf('['));

                // if n is specified, then we use it, otherwise we need to read how big the array is
                // may need to implement lenghtType, but seems unecessary, they are all RRSINT32 afaik
                if (n === '') {
                    n = Object.entries(val).length;
                    if (field.lengthType && field.lengthType == 'INT') {
                        writer.writeInt32(n);
                    } else {
                        if (n == 0) {
                            writer.writeByte(0)
                        } else {
                            writer.writeRrsInt32(n);
                        }
                    }
                } else {
                    n = parseInt(n);
                    if (n != Object.entries(val).length) {
                        console.trace('[#%d !!!] Array should have %d elements, it has %d',
                            bIndex, n, Object.entries(val).length);
                    }
                }

                for (var i = 0; i < n; i++) {
                    this.encode_field(writer, fieldType, field, val[i]);
                }
            } else {
                this.encode_field(writer, fieldType, field, val);
            }
        });
    }

    encode(message, bIndex) {
        var writer = new ByteBuffer();

        if (this.definitions[message.messageType]) {
            if (this.definitions[message.messageType].fields && this.definitions[message.messageType].fields.length) {
                this.encode_fields(writer, this.definitions[message.messageType].fields, message.decoded, bIndex)
            }
        } else {
            console.warn('[#%d ???] Missing definition for %s [%d]',
                bIndex, (EMsg[message.messageType] ? EMsg[message.messageType] : "???"), message.messageType);
        }
        message.decrypted = writer.buffer
    }
}

module.exports = Definitions;
