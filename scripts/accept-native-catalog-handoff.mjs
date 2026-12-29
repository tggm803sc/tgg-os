import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const first=process.env.TGG_HANDOFF_FIRST_URL,same=process.env.TGG_HANDOFF_SAME_URL,second=process.env.TGG_HANDOFF_SECOND_URL,count=Number(process.env.TGG_HANDOFF_EXPECTED_COUNT);
assert(first&&same&&second&&Number.isInteger(count)&&count>=0,'missing fixture handoff');
const key='tgg.hq.operator-registry.v1';
const browser=await chromium.launch({headless:true});
try{
  const remote=await browser.newPage({viewport:{width:390,height:844}});
  let localRequests=0;
  const tempPort=new URLSearchParams(new URL(first).hash.slice('#windows?'.length)).get('catalogPort');
  remote.on('request',r=>{if(new URL(r.url()).port===tempPort)localRequests++;});
  await remote.goto(first.replace(':3002/',':3003/'));
  await remote.getByText('Native catalog handoff refused.',{exact:true}).waitFor();
  assert.equal(localRequests,0);
  assert.equal(await remote.evaluate(k=>localStorage.getItem(k),key),null);
  await remote.close();

  const page=await browser.newPage();
  // No screenshots or raw names: the count may be an owner-only local fixture.
  await page.goto(first);
  await page.getByText('Native catalog imported: '+count+' repository records saved locally.',{exact:true}).waitFor();
  assert.equal(new URL(page.url()).hash,'#windows');
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).repositories.length,key),count);
  const existing=await page.evaluate(k=>localStorage.getItem(k),key);
  await page.goto(same);
  await page.getByText('Native catalog already matches these '+count+' records. No changes.',{exact:true}).waitFor();
  assert.equal(new URL(page.url()).hash,'#windows');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),existing);
  await page.goto(second);
  await page.getByText('Existing catalog differs; it was left unchanged.',{exact:false}).waitFor();
  assert.equal(new URL(page.url()).hash,'#windows');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),existing);
  await page.close();
  console.log('PASS: remote origin refused, native local fragment scrubbed, bounded metadata saved once, identical repeated import unchanged, existing conflicting catalog held; private content not logged.');
}finally{await browser.close();}
