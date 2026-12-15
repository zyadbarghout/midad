export const runtime={deployment:'local',registration:'open',defaultSpeechBackend:'local',auth:'password',processing:'server',limits:{},features:{}};
export function configureRuntime(data){
  runtime.deployment=data.scope==='hosted-service'?'server':'local';
  runtime.registration=data.registration==='invite'?'invite':'open';
  runtime.defaultSpeechBackend=data.default_speech_backend==='device'?'device':'local';
  runtime.auth=data.auth==='chatgpt'?'chatgpt':'password';
  runtime.processing=data.processing==='browser'?'browser':'server';
  runtime.limits=data.limits||{};runtime.features=data.features||{};
  try{const {user,...capabilities}=data;globalThis.localStorage?.setItem('midad-runtime',JSON.stringify(capabilities));}catch{}
}
try{const cached=JSON.parse(globalThis.localStorage?.getItem('midad-runtime')||'null');if(cached)configureRuntime(cached);}catch{}
