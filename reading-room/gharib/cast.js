// Who everyone is and what they look like. Every person here is invented; none stands for anyone in history.
const S={fair:'#e0ae86',warm:'#c98f66',brown:'#a56f49',dark:'#7a4d33',deep:'#5d3a28'};
export const inks={robe:['#e8dcc0','#3f7c86','#8c3f33','#4f6f45','#5a4a86','#c98a3a','#2f3f66','#b8707a'],scarf:['#d8472f','#e8a53a','#2f8a94','#7a4a9a','#f0e6d0','#3f8a4a'],skin:[S.fair,S.warm,S.brown,S.dark,S.deep],hat:['#f2ead9','#d9b36a','#2f5a72','#8c3f33','#38324a','#6a8a5a']};
export const heroLook=s=>({skin:inks.skin[s.look.skin],robe:inks.robe[s.look.robe],trim:'#d9b36a',sash:'#6a4028',trousers:'#5a4a3c',short:true,scarf:inks.scarf[s.look.scarf],bag:'#8a5a34',hat:s.girl?'hijab':['hair','cap','turban'][s.look.top]||'hair',hatColor:inks.hat[s.look.hat],hair:'#2a1a14',height:.94,girth:.93,shoe:'#6a4228',eyes:'#3a2416'});
// [name, pitch of the murmur, shape]
export const cast={
  hero:['',210,null],
  saadun:['سعدون',178,{skin:S.warm,robe:'#c9793a',trim:'#f0dfb4',sash:'#3f6f5a',trousers:'#6a5a44',short:true,hat:'cap',hatColor:'#f2ead9',trim2:1,mustache:false,girth:1.32,height:.95,hair:'#1f1512',brow:'#1f1512',beard:null,shoe:'#5a3a26'}],
  sinan:['الجدّ سنان',118,{skin:S.warm,robe:'#e9dfc8',trim:'#a9814a',coat:'#6b7a55',coatTrim:'#d9b36a',sash:'#8a6a3a',hat:'turban',hatColor:'#f7f1e2',beard:'long',beardColor:'#f0ece4',brow:'#e4dfd6',bushy:true,height:.95}],
  nadir:['نادر الوكيل',128,{skin:S.fair,robe:'#2b2440',trim:'#d9a441',coat:'#6d1f33',coatTrim:'#e0b04a',sash:'#d9a441',hat:'turban',hatColor:'#3a1c3a',cap:'#d9a441',beard:'goat',mustache:true,beardColor:'#1c1416',brow:'#1c1416',height:1.06,girth:.92,shoe:'#2a1a1a'}],
  qufl:['قُفل',96,{skin:S.brown,robe:'#4a5568',trim:'#2c3444',sash:'#8a5a34',hat:'cap',hatColor:'#5a6478',beard:'short',beardColor:'#2a1c16',bushy:true,girth:1.5,height:1.1,short:true,trousers:'#3a3f4c'}],
  miftah:['مفتاح',205,{skin:S.warm,robe:'#4a5568',trim:'#2c3444',sash:'#8a5a34',hat:'turban',hatColor:'#8a93a6',mustache:true,beardColor:'#2a1c16',girth:.78,height:1.02,short:true,trousers:'#3a3f4c'}],
  elder:['أمّ الخير',188,{skin:S.brown,robe:'#5a3f58',trim:'#c98aa0',sash:null,hat:'hijab',hatColor:'#4a4060',hatTrim:'#c98aa0',height:.9,girth:1.1,brow:'#8a8078'}],
  sabir:['العمّ صابر',108,{skin:S.dark,robe:'#b9a67c',trim:'#6a7a3a',sash:'#5a6a3a',hat:'turban',hatColor:'#d9c79a',beard:'long',beardColor:'#ded8cc',brow:'#d0cabd',height:.92,short:true,trousers:'#7a6a4a'}],
  jarA:['حمدان',115,{skin:S.warm,robe:'#3f6a72',trim:'#d9c79a',hat:'keffiyeh',hatColor:'#efe6d2',beard:'short',beardColor:'#2f2018',girth:1.15}],
  jarB:['مرزوق',140,{skin:S.brown,robe:'#8a4a3a',trim:'#e0c48a',hat:'turban',hatColor:'#e4d4ac',mustache:true,beardColor:'#3a2a20',girth:.95}],
  najma:['العمّة نجمة',150,{skin:S.brown,robe:'#22303f',trim:'#c9553a',coat:'#7a2f2a',coatTrim:'#e8b04a',hat:'hijab',hatColor:'#1c2434',hatTrim:'#e8b04a',blind:true,height:.94,brow:'#b8b0a8'}],
  tarif:['طارف',185,{skin:S.brown,robe:'#e8dcc0',trim:'#c9553a',sash:'#c9553a',hat:'keffiyeh',hatColor:'#c94a35',height:.92,girth:.88,short:true,trousers:'#6a5a44'}],
  herder:['راعي الإبل',120,{skin:S.dark,robe:'#8a7a5a',trim:'#4a3a2a',hat:'keffiyeh',hatColor:'#e8dcc0',beard:'short',beardColor:'#1f1612'}],
  rayyan:['ريّان العطّار',134,{skin:S.warm,robe:'#d9a441',trim:'#8a3a24',coat:'#2f6a5a',coatTrim:'#f0d9a0',sash:'#8a3a24',hat:'turban',hatColor:'#e8703a',beard:'short',beardColor:'#6a4a34',girth:1.25,height:.97}],
  mansur:['المحتسب منصور',104,{skin:S.fair,robe:'#f0ead9',trim:'#2f4a6a',coat:'#2f4a6a',coatTrim:'#d9c79a',sash:'#2f4a6a',hat:'turban',hatColor:'#f7f3e8',beard:'long',beardColor:'#4a4440',bushy:true,height:1.04}],
  zaatar:['زعتر',172,{skin:S.fair,robe:'#6a7a3a',trim:'#c9b04a',sash:'#4a3a6a',hat:'cap',hatColor:'#c9b04a',mustache:true,beard:'goat',beardColor:'#5a2f1c',girth:.85,height:.96}],
  fayruz:['الربّان فيروز',92,{skin:S.dark,robe:'#f0e9da',trim:'#2f8a94',coat:'#234a66',coatTrim:'#2f8a94',sash:'#c9553a',hat:'turban',hatColor:'#2f8a94',beard:'short',beardColor:'#cfc9c0',girth:1.18,height:1.07}],
  fisher:['مرجان الصيّاد',125,{skin:S.dark,robe:'#8fa6a8',trim:'#4a6a72',sash:'#a5845c',hat:'cap',hatColor:'#d9c79a',beard:'short',beardColor:'#2a1f1a',short:true,trousers:'#5a6a6a'}],
  rich:['أبو قُفّة',112,{skin:S.fair,robe:'#8a5a8a',trim:'#e0b04a',coat:'#e4d6b4',coatTrim:'#e0b04a',sash:'#e0b04a',hat:'turban',hatColor:'#f0e0ea',beard:'short',beardColor:'#8a7a6a',girth:1.62,height:.95}],
  town1:['بائعة الزيت',196,{skin:S.warm,robe:'#7a8a4a',trim:'#e0d09a',hat:'hijab',hatColor:'#e4dcc0'}],
  town2:['الحمّال',110,{skin:S.brown,robe:'#a5845c',trim:'#5a4a3a',hat:'cap',hatColor:'#8a5a34',beard:'short',beardColor:'#1f1612',girth:1.2,short:true}],
  town3:['صانع الشباك',138,{skin:S.dark,robe:'#5a7a8a',trim:'#d9c79a',hat:'turban',hatColor:'#e4d4ac',beard:'long',beardColor:'#8a847c'}],
  town4:['بائعة العسل',182,{skin:S.fair,robe:'#c9a070',trim:'#8a5a34',hat:'hijab',hatColor:'#a5503a',girth:1.15}],
  town5:['النسّاخ',150,{skin:S.warm,robe:'#e8e0d0',trim:'#4a4a6a',hat:'turban',hatColor:'#f0e9da',beard:'goat',beardColor:'#3a2a20',girth:.85}],
  sailor:['راكب الطبقة السفلى',132,{skin:S.brown,robe:'#8a9a8a',trim:'#4a5a5a',sash:'#a5453a',hat:'cap',hatColor:'#c9b48a',beard:'short',beardColor:'#2a1c14',short:true,trousers:'#5a5044'}],
  sailor2:['راكبة',190,{skin:S.warm,robe:'#a56a5a',trim:'#e0c48a',hat:'hijab',hatColor:'#e8dcc4'}],
  archer:['سهام الرامية',178,{skin:S.warm,robe:'#5a6a3a',trim:'#e0b04a',coat:'#8a3a2c',coatTrim:'#e0b04a',sash:'#3a2a1c',hat:'hijab',hatColor:'#d9c79a',hatTrim:'#8a3a2c',height:.98,girth:.9}],
  badra:['الشيخة بدرة',162,{skin:S.warm,robe:'#35506a',trim:'#e0c48a',coat:'#e9e2d2',coatTrim:'#c9a45a',hat:'hijab',hatColor:'#f7f3ea',hatTrim:'#c9a45a',brow:'#8a847c',height:.97}],
  ajib:['عجيب القصّاص',146,{skin:S.fair,robe:'#3a7a6a',trim:'#f0c04a',coat:'#c94f7a',coatTrim:'#f0c04a',sash:'#f0c04a',hat:'turban',hatColor:'#f0c04a',cap:'#c94f7a',beard:'goat',mustache:true,beardColor:'#4a2a1c',girth:.9,height:1.03,coatOpen:44}],
  nawwar:['نوّار',198,{skin:S.warm,robe:'#46506e',trim:'#9fb0d0',coat:'#2a3046',coatTrim:'#9fb0d0',hat:'hijab',hatColor:'#7f8fb5',height:.94,girth:.9,bag:'#5a4a3a'}],
  copyist:['وردان',176,{skin:S.brown,robe:'#d9d0ba',trim:'#6a4a34',sash:'#6a4a34',hat:'cap',hatColor:'#6a4a34',height:.9,girth:.85}],
  shepherd:['الراعي جبل',100,{skin:S.warm,robe:'#7a6a58',trim:'#4a3a2e',coat:'#c9bca4',coatTrim:'#8a7a64',hat:'cap',hatColor:'#5a4a3a',beard:'short',beardColor:'#5a4a40',girth:1.25}],
  lostBoy:['ياسر الصغير',240,{skin:S.warm,robe:'#a5503a',trim:'#e0c48a',hat:'hair',child:true,short:true,scarf:'#e8b04a'}],
  pupil1:['طالبة',205,{skin:S.fair,robe:'#6a5a86',trim:'#d9c79a',hat:'hijab',hatColor:'#d9d0ea',height:.92}],
  pupil2:['طالب',165,{skin:S.dark,robe:'#4a6a5a',trim:'#d9c79a',hat:'cap',hatColor:'#e8e0c8',height:.93,girth:.9}],
  pupil3:['طالب',150,{skin:S.warm,robe:'#8a6a4a',trim:'#d9c79a',hat:'turban',hatColor:'#efe6d2',beard:'goat',beardColor:'#2a1c14'}],
  judge:['القاضي نجيب',98,{skin:S.brown,robe:'#efe8d8',trim:'#1f3a34',coat:'#1f3a34',coatTrim:'#d9b36a',sash:'#d9b36a',hat:'turban',hatColor:'#fbf8ef',beard:'huge',beardColor:'#efeae0',brow:'#e4dfd6',bushy:true,height:1.02,girth:1.1}],
  clerk:['كاتب المجلس',156,{skin:S.fair,robe:'#c9b48a',trim:'#5a3a26',sash:'#5a3a26',hat:'turban',hatColor:'#e4dcc8',beard:'goat',beardColor:'#6a5a4a',girth:.9}],
  innkeeper:['صاحبة الخان',170,{skin:S.brown,robe:'#a5453a',trim:'#e8c48a',hat:'hijab',hatColor:'#f0d9a8',girth:1.3,height:.95}],
  lampkeeper:['سراج',215,{skin:S.warm,robe:'#e0a43a',trim:'#8a3a24',hat:'cap',hatColor:'#8a3a24',child:true,short:true}],
  waqfman:['ناظر الأوقاف',116,{skin:S.warm,robe:'#5a6a7a',trim:'#d9b36a',coat:'#3a2f4a',hat:'turban',hatColor:'#efe8d8',beard:'long',beardColor:'#6a625a'}],
  traveller:['عابر سبيل',130,{skin:S.dark,robe:'#b5a27a',trim:'#6a5a3a',coat:'#7a6a4a',hat:'keffiyeh',hatColor:'#e8dfc8',beard:'short',beardColor:'#2a1f18',bag:'#6a4a2e'}],
  // the second part
  ruba:['الحكيمة رُبى',152,{skin:S.warm,robe:'#2f5a5e',trim:'#e8b04a',coat:'#8a4a30',coatTrim:'#e8c48a',hat:'hijab',hatColor:'#f0dfc0',hatTrim:'#8a4a30',height:.96,girth:1.06,brow:'#a59c92'}],
  rashid:['رشيد الطحّان',98,{skin:S.warm,robe:'#e4dccb',trim:'#8a6a4a',sash:'#7a5236',hat:'cap',hatColor:'#f2ead9',beard:'long',beardColor:'#8a7f74',brow:'#6a5f55',bushy:true,girth:1.42,height:1.08,shoe:'#4a3424'}],
  sawsan:['سوسن',236,{skin:S.brown,robe:'#d8693a',trim:'#f0d9a0',hat:'hijab',hatColor:'#2f8a94',hatTrim:'#f0d9a0',child:true,short:true,trousers:'#6a4a5a',scarf:null}],
  shahin:['شاهين التاجر',122,{skin:S.fair,robe:'#23503f',trim:'#e0b04a',coat:'#d9cdb2',coatTrim:'#23503f',sash:'#e0b04a',hat:'turban',hatColor:'#23503f',cap:'#e0b04a',beard:'short',mustache:true,beardColor:'#3a2f28',girth:1.02,height:1.05}]};
// What makes each face its own (see faceOf in people.js), and who is old.
const faces={saadun:{cheek:1,nose:1.1,jaw:1.06,eye:1.06,lips:1.15,chin:-.2},sinan:{nose:1.25,noseW:1.1,hook:.6,cheek:-.5,brow:.9,long:1.04,old:1},nadir:{nose:1.2,noseW:.84,hook:1.2,jaw:.88,long:1.1,chin:1,cheek:-1,eye:.94,lips:.8,brow:.8},qufl:{jaw:1.22,noseW:1.35,nose:1.2,brow:1.5,eye:.9,long:1.02,chin:.8,lips:1.15},miftah:{jaw:.82,long:1.12,nose:1.35,noseW:.86,cheek:-1,eye:1.12,chin:-.4},
  elder:{cheek:.4,nose:1.05,noseW:1.05,jaw:1,eye:.96,lips:1,old:1},sabir:{noseW:1.25,cheek:-.8,lips:1.2,long:1.05,brow:.6,old:1},jarA:{jaw:1.1,noseW:1.15,brow:.7,nose:1.1},jarB:{long:1.08,nose:1.25,jaw:.9,cheek:-.5},najma:{jaw:.94,nose:1.02,cheek:.1,long:1.03,old:1},tarif:{nose:.94,jaw:.92,eye:1.08,cheek:.3,lips:1.1},herder:{noseW:1.2,cheek:-.7,long:1.06,brow:1},
  rayyan:{cheek:1.1,nose:1.3,noseW:1.2,eye:1.02,lips:1.2},mansur:{nose:1.2,noseW:.95,hook:.8,jaw:1.04,long:1.06,brow:1.3,cheek:-.5,chin:.5,lips:.85},zaatar:{long:1.08,jaw:.86,nose:1.15,eye:1.1,noseW:.95,chin:.2,cheek:-.3},fayruz:{jaw:1.16,noseW:1.3,brow:1,lips:1.25,cheek:.2,chin:.6,old:1},fisher:{noseW:1.2,lips:1.25,jaw:1.02,cheek:-.2},rich:{cheek:1.4,jaw:1.2,noseW:1.15,nose:.95,eye:.9,lips:1.1,long:.96},
  town2:{jaw:1.15,noseW:1.2,brow:.8},town3:{long:1.05,noseW:1.15,cheek:-.6,old:1},town4:{cheek:.8,jaw:1.02},town5:{jaw:.88,long:1.07,nose:1.15,cheek:-.7},sailor:{jaw:1.06,nose:1.15,noseW:1.1},archer:{jaw:.94,nose:.95,brow:-.2,eye:1.04,cheek:0,chin:.1},badra:{jaw:.92,nose:1,long:1.03,cheek:.1,lips:1.05,old:1},ajib:{nose:1.3,noseW:1,jaw:.88,eye:1.12,lips:1.2,chin:.6,cheek:.2},
  nawwar:{eye:1.12,nose:.85,jaw:.87,lips:1.15,cheek:.3},copyist:{jaw:.9,nose:.98,eye:1.06,cheek:-.1,long:1.02},shepherd:{jaw:1.14,noseW:1.2,brow:.9,cheek:.4},lostBoy:{cheek:1.2},pupil1:{nose:.9,cheek:.6},pupil2:{noseW:1.12,jaw:.95,lips:1.2},pupil3:{nose:1.15,jaw:.95},judge:{nose:1.2,noseW:1.1,hook:.5,brow:1,cheek:-.2,long:1.04,old:1},clerk:{nose:1.2,jaw:.86,noseW:.9,cheek:-.8,eye:.95},
  innkeeper:{cheek:1.1,jaw:1.04,lips:1.25},lampkeeper:{cheek:.7,nose:.8,eye:1.12},waqfman:{nose:1.1,hook:.5,cheek:.2,jaw:1.02},traveller:{noseW:1.15,cheek:-.6,long:1.05},ruba:{nose:1.1,hook:.3,jaw:.98,cheek:.2,long:1.02,lips:1.05,old:1},rashid:{jaw:1.18,noseW:1.25,nose:1.15,brow:1.2,cheek:.5,eye:.92,lips:1.1},sawsan:{cheek:1.1,eye:1.14,nose:.78,lips:1.1},shahin:{nose:1.28,hook:.9,noseW:.92,jaw:.96,long:1.05,cheek:-.4,chin:.4,brow:.6}};
for(const [k,{old,...f}] of Object.entries(faces)){cast[k][2].face=f;cast[k][2].old=!!old;}
const pick=(a,i)=>a[i%a.length],vary=(i,k,m)=>((i*k)%7/3-1)*m;
// People of the streets, each a little different.
export const passer=i=>{const she=i%2===0,skin=pick(Object.values(S),i*3+1),face={jaw:(she?.92:1.02)+vary(i,3,.1),long:1+vary(i,5,.06),nose:(she?.9:1.12)+vary(i,2,.16),noseW:1+vary(i,4,.16),cheek:vary(i,6,.8),lips:1.05+vary(i,3,.15)};return she?{skin,face,robe:pick(['#5a6a86','#8a5a6a','#6a7a5a','#a5764a','#4a5a5a','#7a5a86'],i),trim:'#d9c79a',hat:'hijab',hatColor:pick(['#e8dcc4','#4a5a72','#a5503a','#c9b48a','#38324a','#8fa69a'],i*5+2),height:.92+.05*(i%3),girth:.9+.12*(i%4)}:{skin,face,robe:pick(['#c9b48a','#6a8a8a','#8a6a4a','#e4dac4','#5a6a4a','#a5603a'],i),trim:pick(['#8a5a34','#3f5a5a'],i),sash:pick(['#8a3a2c','#3f5a6a','#6a5a2f'],i),coat:i%3===0?pick(['#5a4a3a','#3f5a5a','#6a3f3a'],i):null,hat:pick(['turban','cap','keffiyeh','turban'],i>>1),hatColor:pick(['#efe6d2','#d9b36a','#e8e0d0','#a5503a'],i>>1),beard:pick(['short','long',null,'goat'],i>>1),beardColor:pick(['#2a1c14','#6a5a4a','#1f1612','#d9d2c6'],i>>1),height:.95+.05*(i%3),girth:.88+.16*(i%4)};};
