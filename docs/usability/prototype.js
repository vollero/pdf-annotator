// All three proposals operate on the existing editor and its real save/export paths.
import './src/app.js'
const $=id=>document.getElementById(id)
const form=$('note-form')
const metadata=document.createElement('details')
metadata.id='review-details'
const label=document.createElement('summary')
label.textContent='Author, tags and placement'
metadata.append(label)
form.querySelector('.comment-fields').before(metadata)
for (const field of ['.comment-fields','#tags-hint','label:has(#remember-author)','.note-placement']) {
  metadata.append(form.querySelector(field))
}
form.addEventListener('invalid',event=>{
  if (metadata.contains(event.target)) metadata.open=true
},true)
$('note-dialog').addEventListener('close',()=>{metadata.open=false})

const pdf=$('export'), annotations=$('export-annotations')
const trigger=document.createElement('button')
trigger.id='review-share'
trigger.className='button primary'
trigger.textContent='Share or export'
trigger.setAttribute('aria-haspopup','dialog')
pdf.before(trigger)
pdf.hidden=true
const share=document.createElement('dialog')
share.id='review-export'
share.setAttribute('aria-labelledby','review-export-title')
share.innerHTML='<h2 id="review-export-title">Share or export</h2><button id="review-pdf"><strong>Annotated PDF</strong><span>For reading in any PDF viewer. Includes visible marks and typed comments.</span></button><button id="review-editable"><strong>Editable annotations</strong><span>For another Margin user with this exact PDF. Includes all sets and handwritten notebooks.</span></button><p>To print handwritten pages, open the notebook and choose Export notebooks.</p><button id="review-cancel" class="button">Cancel</button>'
document.body.append(share)
function sync() {
  trigger.disabled=pdf.disabled && annotations.disabled
  $('review-pdf').disabled=pdf.disabled
  $('review-editable').disabled=annotations.disabled
}
const observer=new MutationObserver(sync)
for (const control of [pdf,annotations]) observer.observe(control,{attributes:true,attributeFilter:['disabled']})
sync()
trigger.onclick=()=>share.showModal()
$('review-cancel').onclick=()=>share.close()
for (const [choice,target] of [['review-pdf',pdf],['review-editable',annotations]]) {
  $(choice).onclick=()=>{share.close();target.click()}
}
