const assert=require('node:assert/strict')
module.exports=async function gallery(page,go){
 const titles=['BEAM DUEL','Group 10','The board','Beam rules','Review 1','Review 2','Review 3']
 const times=[5.65,8,9.8,13.5,23.7,25.5,27.4]
 for(const [i,t] of times.entries()){
   await go(t)
   assert.equal(await page.textContent('#heading'),titles[i])
   if(i===3){
     const outcomes=['Hit','R2','Reflection','Reflection','B2']
     for(let k=0;k<5;k++){
       if(k)await page.click('#nextShot')
       await page.waitForFunction(k=>document.querySelector('#result').textContent.startsWith((k+1)+' /'),k)
       assert.ok((await page.textContent('#result')).endsWith('→ '+outcomes[k]))
     }
     await page.click('#prevShot')
     await page.waitForFunction(()=>document.querySelector('#result').textContent.startsWith('4 /'))
   }
   await page.click('#openCard')
   await page.waitForSelector('dialog[open]')
   assert.equal(await page.textContent('#detailTitle'),titles[i])
   if(i>4)assert.match(await page.textContent('#detailSummary'),/Planned/)
   const note=await page.textContent('#detailNote')
   assert.match(note,[/Group 10/,/BEAM DUEL/,/next turn/,/directly ahead first/,/Branch and Bound/,/memory/,/whole board/][i])
   await page.keyboard.press('Escape')
   await page.waitForSelector('#openCard:focus')
 }
 await page.click('#solo')
 await page.waitForSelector('#cardNav',{state:'hidden'})
 await page.click('#solo')
 await page.waitForSelector('#cardNav')
}
if(require.main===module)require('../smoke.cjs').run([module.exports])
