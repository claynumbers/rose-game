import {createExtractorFromFile} from 'node-unrar-js';
import fs from 'fs'; import path from 'path';
const [,, rar, out] = process.argv;
const ex = await createExtractorFromFile({filepath: rar, targetPath: out});
const {files} = ex.extract(); for (const f of files) console.log(f.fileHeader.name, f.fileHeader.unpSize);
