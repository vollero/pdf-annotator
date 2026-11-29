import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument, PDFName } from 'pdf-lib'
import { applyLinkChanges, resolveLink } from '../extension/src/document-links.js'
import { exportAnnotations, mergeAnnotations, readAnnotations } from '../extension/src/annotation-file.js'
import { exportDocument, unpack } from '../dist/src/pdf-annotations.js'

const hash='1'.repeat(64)
const mark={type:'note',id:'source',point:[.2,.2],page:1,text:'Compare these values',color:'#006644'}
const target={type:'highlight',id:'dest',rects:[[.4,.6,.1,.02]],page:2,text:'Experimental result',color:'#669933'}
const dot={page:3,point:[0,1],label:'Figure 3'}
const ref={annotation:target.id}
const source={...mark,links:[ref,dot]}

test('document-scoped links use format 14 and preserve old exports and independent edits',async()=>{
  const blob=exportAnnotations(hash,3,[source,target]), header=JSON.parse(await blob.text())
  assert.equal(header.version,14)
  assert.deepEqual(await readAnnotations(blob,hash,3),[source,target])
  await assert.rejects(readAnnotations(blob,'2'.repeat(64),3),/fingerprint/)
  assert.equal(JSON.parse(await exportAnnotations(hash,3,[mark,target]).text()).version,1)
  const patch=(links,extras={})=>readAnnotations(new Blob([JSON.stringify({...header,...extras,annotations:[{...mark,links}]})]),hash,3)
  for(const links of [[],[ref,ref],[dot,{...dot,label:'Another name'}],[{annotation:'source'}],[{annotation:''}],
    [{...dot,page:4}],[{...dot,point:[1.1,0]}],[{...dot,label:'a\nb'}],[{...dot,url:'https://example.org'}],
    [{...ref,page:1}],Array.from({length:65},(_,i)=>({annotation:'a'+i}))])await assert.rejects(patch(links),/Invalid/)
  await assert.rejects(patch([dot],{version:13}),/Invalid/)
  const additional={page:1,point:[.3,.3]}
  const current={...source,links:[ref,dot,additional]}
  applyLinkChanges(current,[ref,dot],[dot])
  assert.deepEqual(current.links,[dot,additional])
  assert.deepEqual(mergeAnnotations([current],[source]).marks[0].links,[dot,additional,ref])
  assert.deepEqual(mergeAnnotations([source],[mark]).marks[0].links,source.links)
  assert.deepEqual(resolveLink(ref,new Map([['dest',target]])).point,[.4,.6])
  assert.equal(resolveLink(ref,new Map()),undefined)
})

test('PDF comments retain shareable destinations and omit links to excluded marks',async()=>{
  const pdf=await PDFDocument.create()
  for(let i=0;i<3;i++)pdf.addPage([500,700])
  const original=await pdf.save(), viewport=()=>({width:500,height:700,userUnit:1,convertToPdfPoint:(x,y)=>[x,700-y]})
  for(const marks of [[source,target],[source]]) {
    const bytes=await exportDocument(original,marks,viewport)
    const expected=marks.length===2 ? [ref,dot] : [dot]
    assert.deepEqual((await unpack(bytes)).marks[0].links,expected)
    const exported=await PDFDocument.load(bytes)
    const text=exported.getPage(0).node.Annots().lookup(0).lookup(PDFName.of('Contents')).decodeText()
    assert.match(text,/Figure 3 · page 3/)
    assert.equal(text.includes('Experimental result'),marks.length===2)
  }
})
