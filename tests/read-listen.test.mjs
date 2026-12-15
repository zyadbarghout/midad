import test from 'node:test';
import assert from 'node:assert/strict';
import {narrationChunks} from '../www/read-listen.js';

test('page narration preserves Arabic words, punctuation and order across bounded passages',()=>{
  const text=('الكلام هو اللفظ المركب المفيد بالوضع. وأقسامه ثلاثة: اسم وفعل وحرف.\n').repeat(40);
  const chunks=narrationChunks(text);
  assert.ok(chunks.length>1);assert.ok(chunks.every(s=>s.length<=651&&s.trim()));
  assert.equal(chunks.join(' ').replace(/\s+/g,' ').trim(),text.replace(/\s+/g,' ').trim());
  assert.deepEqual(narrationChunks('   '),[]);
});

test('very long text without punctuation or spaces still stays within TTS limits',()=>{
  const chunks=narrationChunks('أ'.repeat(5000));
  assert.equal(chunks.join(''),'أ'.repeat(5000));assert.ok(chunks.every(s=>s.length<=650));
});
