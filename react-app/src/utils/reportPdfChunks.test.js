import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { chunkArray, mergePdfParts } from './reportPdfChunks.js';

test('42 students are split into chunks no larger than ten',()=>{
  const chunks=chunkArray(Array.from({length:42},(_,index)=>index),10);
  assert.deepEqual(chunks.map(chunk=>chunk.length),[10,10,10,10,2]);
  assert.deepEqual(chunks.flat(),Array.from({length:42},(_,index)=>index));
});
test('PDF parts merge into one document with all pages',async()=>{
  const parts=[];
  for(let index=0;index<2;index+=1){
    const doc=await PDFDocument.create();
    doc.addPage();
    parts.push(new Uint8Array(await doc.save()));
  }
  const merged=await mergePdfParts(parts);
  const output=await PDFDocument.load(await merged.arrayBuffer());
  assert.equal(output.getPageCount(),2);
});
test('chunk size is constrained to ten or fewer',()=>{
  assert.throws(()=>chunkArray([1,2],11),RangeError);
});
