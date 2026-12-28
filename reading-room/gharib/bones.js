// The skeleton that tools/gharib-folk.mjs sculpts around and people.js moves. Metres, facing +z, the left side is +x.
export const LEAN=.6; // the arms are sculpted this far out from the sides, so shoulders and armpits stay smooth
export const ARM=[.166,1.386,-.006],UPPER=.262,LOWER=.25,EYE=[.0335,1.662,.0735],EYE_R=.0172,HEAD_Y=1.655;
// name: [parent, x, y, z] with the arms hanging down
const side=(n,q)=>({['clav'+n]:['chest',.035*q,1.425,-.01],['arm'+n]:['clav'+n,ARM[0]*q,ARM[1],ARM[2]],['fore'+n]:['arm'+n,ARM[0]*q,ARM[1]-UPPER,ARM[2]],['hand'+n]:['fore'+n,ARM[0]*q,ARM[1]-UPPER-LOWER,ARM[2]],['fing'+n]:['hand'+n,ARM[0]*q,ARM[1]-UPPER-LOWER-.092,ARM[2]],
  ['leg'+n]:['hips',.092*q,.92,0],['shin'+n]:['leg'+n,.092*q,.5,.004],['foot'+n]:['shin'+n,.092*q,.085,-.012],
  ['eye'+n]:['head',EYE[0]*q,EYE[1],EYE[2]],['lid'+n]:['head',EYE[0]*q,EYE[1],EYE[2]],['brow'+n]:['head',.036*q,1.688,.09],['lip'+n]:['jaw',.022*q,1.594,.092]});
export const bones={root:[null,0,0,0],hips:['root',0,.94,0],spine:['hips',0,1.07,0],chest:['spine',0,1.23,0],neck:['chest',0,1.455,-.018],head:['neck',0,1.54,-.006],jaw:['head',0,1.63,.012],...side('L',1),...side('R',-1),
  skF:['hips',0,.98,0],skB:['hips',0,.98,0],skF2:['skF',0,.52,.08],skB2:['skB',0,.52,-.08],skL:['hips',0,.98,0],skR:['hips',0,.98,0],cape:['chest',0,1.41,-.1],tail:['cape',0,1.03,-.15]};
export const names=Object.keys(bones);
