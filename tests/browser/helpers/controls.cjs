'use strict';
// All interactions go through visible controls in the offline editor.
const assert=require('node:assert/strict');
const first=(p,s)=>p.locator(s+':visible').first();
async function details(p,via='click'){
  const button=first(p,'.object-actions [data-arch-action=details]');
  await button.waitFor();
  if(via==='Enter')await p.keyboard.press('Enter');else await button.click();
  await first(p,'.r141-details [data-arch-action=close-details]').waitFor();
}
async function closeDetails(p){
  await first(p,'.r141-details [data-arch-action=close-details]').click();
  await first(p,'.r141-details').waitFor({state:'hidden'});
}
async function project(p,selector){
  await first(p,'.wiu-project>summary').click();
  await first(p,'.wiu-project '+selector).click();
}
async function quickLink(p){
  await first(p,'.drawing-layers>summary').click();
  await first(p,'[data-action=quick-link]').click();
  await first(p,'#wiu-link-expr').waitFor();
}
async function layer(p,name){
  await first(p,'.drawing-layers>summary').click();
  await first(p,'[data-arch-action=layer][data-layer='+name+']').click();
  assert.equal(await p.locator('[data-arch-action=layer][aria-pressed=true]').getAttribute('data-layer'),name);
}
async function template(p){
  await first(p,'.tool-stack [data-action=help-menu]').click();
  await first(p,'.help169 details>summary').click();
  await first(p,'.help169 [data-tool-action=wb-practice-intro]').click();
}
module.exports={template,details,closeDetails,project,quickLink,layer};
