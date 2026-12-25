// What the traveller can wear, and the pieces it is drawn with. The head is always a plain wrap without a face.
import {part} from './journey-models.js';

export const inks=[['نيلي','#35568f'],['أخضر','#3f7257'],['زنجفري','#a93f2c'],['بنفسجي','#6d5690'],['فيروزي','#2f8a8a'],['عسلي','#c98f35'],['رملي','#cdb48a'],['أبيض','#f4eddd'],['وردي','#c98083'],['رمادي','#6f7480'],['بني','#7a5237'],['كحلي','#2b3550']];
// One row of the designer each: a colour, or one of a few things. «none» leaves the piece out.
export const wear=[
  {id:'robe',name:'الثوب'},{id:'trim',name:'حاشية الثوب'},{id:'cloak',name:'العباءة',none:'بلا عباءة'},
  {id:'head',name:'غطاء الرأس',of:['عمامة','طاقية','غترة','خمار']},{id:'wrap',name:'لون غطاء الرأس'},{id:'belt',name:'الحزام',none:'بلا حزام'},
  {id:'hold',name:'في اليد',of:['عصا وقنديل','عصا','قنديل','لا شيء']},{id:'bag',name:'الحقيبة',of:['بلا حقيبة','حقيبة على الكتف']},{id:'tall',name:'القامة',of:['قصيرة','متوسطة','طويلة']}
];
const plain={robe:0,trim:6,cloak:-1,head:0,wrap:7,belt:5,hold:0,bag:1,tall:1};
// A saved look may be older than the wardrobe, so whatever is unknown falls back to the plain one.
export const readLook=(saved,robe=0)=>Object.fromEntries(wear.map(({id,none,of})=>{const v=saved?.[id]??(id==='robe'?robe:plain[id]);return [id,Number.isInteger(v)&&v>=(none?-1:0)&&v<(of||inks).length?v:plain[id]];}));
export const tint=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255*1.1);
export const sizeOfLook=look=>.85*[.92,1,1.08][look.tall];

// The pieces for one moment of a walk: swing is how far the legs are apart, hop how far the feet are off the ground.
export function figure(look,swing=0,hop=0){
  const lean=part(0,0,0,.05*Math.abs(swing)),out=[],add=(mesh,p,ink)=>out.push({mesh,part:p,...(ink===undefined?{}:{tint:tint(inks[ink][1])})}),staff=look.hold<2,lamp=look.hold===0||look.hold===2;
  add('robe',lean,look.robe);add('trim',lean,look.trim);add('head',lean);add(['turban','cap','shawl','veil'][look.head],lean,look.wrap);
  if(look.cloak>=0)add('cloak',lean,look.cloak);if(look.belt>=0)add('belt',lean,look.belt);if(look.bag)add('bag',lean);
  add('foot',part(-4.5,hop*2,swing*5,hop*.5));add('foot',part(4.5,hop*3.5,-swing*5,hop*.7));
  add('arm',part(-10,36,0,-swing*.6-hop*.9,0,-.25-hop*.5),look.robe);add('arm',part(10,36,0,staff||lamp?-.75+swing*.12:swing*.6-hop*.9,0,.3+hop*.4),look.robe);
  if(staff)add('staff',part(14,1+hop*4,10,swing*.05));if(lamp)add('lantern',staff?part(14,58+hop*4,14,swing*.16):part(14,25+hop*4,14,swing*.2));
  return out;
}
