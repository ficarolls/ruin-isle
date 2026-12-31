import { Uint16BufferAttribute } from 'three';

// The seated and kneeling Keepers are separate copies of the same GLB.
// Each row holds a vertex, four bone indices and three weights. The last
// weight is the remainder, so the four always sum to exactly 65535.
export function applyHeldFit(skin, bytes) {
  decode(skin, bytes, 1367);
}

export function applyLetFit(skin, bytes) {
  decode(skin, bytes, 36);
}

function decode(skin, bytes, rows) {
  const g=skin.geometry,source=g.attributes.skinWeight;
  if(source.count!==17878 || bytes.byteLength!==rows*12 || skin.name!=='KeeperBody' ||
      !source.normalized || source.array.BYTES_PER_ELEMENT!==1 || source.itemSize!==4)
    throw Error('unexpected held Keeper or patch');
  const copy=g.clone(),index=copy.attributes.skinIndex;
  const weights=new Uint16Array(source.count*4);
  // Preserve the original normalized byte weights exactly: 65535 = 257 * 255.
  for(let i=0;i<source.count;i++)for(let j=0;j<4;j++)
    weights[4*i+j]=Math.round(source.getComponent(i,j)*255)*257;
  const table=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let last=-1;
  for(let offset=0;offset<bytes.byteLength;offset+=12){
    const i=table.getUint16(offset,true);
    if(i<=last || i>=source.count)throw Error('invalid patch order or row');
    last=i;
    let left=65535;
    for(let j=0;j<4;j++){
      const bone=table.getUint8(offset+2+j);
      const units=j===3 ? left : table.getUint16(offset+6+j*2,true);
      if(bone>=skin.skeleton.bones.length || units>left)throw Error('invalid patch slot');
      index.setComponent(i,j,bone);
      weights[4*i+j]=units;
      left-=units;
    }
  }
  copy.setAttribute('skinWeight',new Uint16BufferAttribute(weights,4,true));
  skin.geometry=copy;
  skin.boundingBox=null;
  skin.boundingSphere=null;
}
