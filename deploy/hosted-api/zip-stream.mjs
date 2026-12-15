// Streaming stored ZIP: original PDFs are never buffered as one full backup.
const encoder=new TextEncoder(),table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc=(value,bytes)=>{for(const b of bytes)value=table[(value^b)&255]^(value>>>8);return value>>>0;};
function record(size,signature){const b=new Uint8Array(size),v=new DataView(b.buffer);v.setUint32(0,signature,true);return [b,v];}
export function zipStream(entries){
  const iterator=(async function*(){let offset=0;const central=[];
    for await(const entry of entries){const name=encoder.encode(entry.name),[header,h]=record(30+name.length,0x04034b50),start=offset;h.setUint16(4,20,true);h.setUint16(6,0x808,true);h.setUint16(26,name.length,true);header.set(name,30);offset+=header.length;yield header;let checksum=0xffffffff,size=0;
      const stream=entry.stream||new Blob([entry.data]).stream(),reader=stream.getReader();try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>0xffffffff)throw Error('Backup file exceeds ZIP limit.');checksum=crc(checksum,value);offset+=value.length;yield value;}}finally{await reader.cancel().catch(()=>{});}checksum=(checksum^0xffffffff)>>>0;
      const [descriptor,d]=record(16,0x08074b50);d.setUint32(4,checksum,true);d.setUint32(8,size,true);d.setUint32(12,size,true);offset+=16;yield descriptor;
      const [item,c]=record(46+name.length,0x02014b50);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x808,true);c.setUint32(16,checksum,true);c.setUint32(20,size,true);c.setUint32(24,size,true);c.setUint16(28,name.length,true);c.setUint32(42,start,true);item.set(name,46);central.push(item);
    }
    const start=offset;for(const c of central){offset+=c.length;yield c;}const [end,e]=record(22,0x06054b50);e.setUint16(8,central.length,true);e.setUint16(10,central.length,true);e.setUint32(12,offset-start,true);e.setUint32(16,start,true);yield end;
  })();
  return new ReadableStream({async pull(controller){try{const next=await iterator.next();if(next.done)controller.close();else controller.enqueue(next.value);}catch(error){controller.error(error);}},async cancel(){await iterator.return();}});
}
