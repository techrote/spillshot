import test from 'node:test';
import assert from 'node:assert/strict';
import {APPEARANCE_KEY,APPEARANCE_DEFAULT,APPEARANCE_TOGGLES,readAppearance,writeAppearance} from '../src/appearance.js';
const memory=()=>{const items=new Map();return {items,getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)};};
test('all existing toggles and look persist separately from campaign',()=>{
 const storage=memory(),campaign='spillshot-campaign-v1';storage.setItem(campaign,'unchanged');
 const changed={...APPEARANCE_DEFAULT,look:'foundry',shadows:false,materialPrints:false};
 assert.equal(APPEARANCE_TOGGLES.length,15);
 assert.deepEqual(readAppearance(storage),{options:APPEARANCE_DEFAULT,restored:false});
 assert.equal(writeAppearance(storage,changed),true);
 assert.deepEqual(readAppearance(storage),{options:changed,restored:true});
 assert.equal(storage.getItem(campaign),'unchanged');
 assert.equal(writeAppearance(storage,APPEARANCE_DEFAULT),true);
 assert.deepEqual(readAppearance(storage).options,APPEARANCE_DEFAULT);
 assert.equal(storage.getItem(campaign),'unchanged');
});
test('malformed, overlong, unknown fields and unsupported versions cannot poison defaults',()=>{
 const storage=memory();
 for(const invalid of ['{','null','[]','{"version":2,"values":{"look":"classic"}}','{"version":1,"values":[]}', 'x'.repeat(4097)]){
  storage.setItem(APPEARANCE_KEY,invalid);
  assert.deepEqual(readAppearance(storage),{options:APPEARANCE_DEFAULT,restored:false});
 }
 storage.setItem(APPEARANCE_KEY,'{"version":1,"values":{"look":"bad","shadows":false,"optics":"false","score":100,"__proto__":{"look":"classic"}}}');
 assert.deepEqual(readAppearance(storage),{options:{...APPEARANCE_DEFAULT,shadows:false},restored:true});
 assert.equal(writeAppearance(storage,{...APPEARANCE_DEFAULT,look:'exhibit',dangerousUnknown:true,score:100}),true);
 assert.deepEqual(Object.keys(JSON.parse(storage.getItem(APPEARANCE_KEY)).values),Object.keys(APPEARANCE_DEFAULT));
});
test('storage unavailability and copying are graceful',()=>{
 const blocked={getItem(){throw Error('private')},setItem(){throw Error('full')}};
 for(const storage of [undefined,blocked]){
  const first=readAppearance(storage);first.options.shadows=false;
  assert.equal(readAppearance(storage).options.shadows,true);
  assert.equal(writeAppearance(storage,first.options),false);
 }
});
