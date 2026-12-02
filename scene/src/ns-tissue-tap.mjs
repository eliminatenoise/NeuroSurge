/** A local illustrative deformation for named tissue clicks with no joint action. */
export function tissueTapFraction(age, half) {
  if (!(half > 0 && age >= 0 && age < 2*half)) return 0;
  const t=age<=half ? age/half : 2-age/half;
  return t*t*(3-2*t);
}

// Source coordinates are millimetres. Preserve the end quarters. Where attachment
// mechanics are unavailable, bulge only the central surface along its own normals.
export function tissueTapOffsets(position,normal) {
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<position.count;i++) for(let k=0;k<3;k++){
    const v=position.getComponent(i,k);lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);
  }
  const spans=hi.map((v,i)=>v-lo[i]),axis=spans.indexOf(Math.max(...spans)),len=spans[axis];
  const out=new Float32Array(3*position.count);
  if (!(len>.001)) return out;
  const maximum=Math.min(2.2,.035*len);
  for(let i=0;i<position.count;i++){
    const u=(position.getComponent(i,axis)-lo[axis])/len;
    if (u<=.25 || u>=.75) continue;
    const amplitude=maximum*Math.sin((u-.25)*Math.PI*2)**2;
    for(let k=0;k<3;k++)out[3*i+k]=amplitude*normal.getComponent(i,k);
  }
  return out;
}

export function createTissueTap(THREE,resolve){
  const states=new Map(),geometries=new WeakMap(),levels=new Map();
  function clearMesh(state){
    for(const [mesh,rec] of state.meshes){
      if(mesh.geometry===rec.shape){
        mesh.geometry=rec.original;
        mesh.morphTargetInfluences=rec.oldInfluences;
        mesh.morphTargetDictionary=rec.oldDictionary;
      }
    }
    state.meshes.clear();
  }
  function bind(state,mesh){
    if (!mesh?.geometry || !mesh.geometry.attributes.normal) return;
    let rec=state.meshes.get(mesh);
    if (rec && mesh.geometry===rec.shape) return rec;
    const original=mesh.geometry;
    if (original.morphAttributes.position?.length) return;
    let shape=geometries.get(original);
    if(!shape) {
      // Reuse the exact live pose/LOD buffers and index. Only the morph deltas are new.
      shape=new THREE.BufferGeometry(); shape.setIndex(original.index);
      for(const [k,a] of Object.entries(original.attributes))shape.setAttribute(k,a);
      shape.groups=original.groups.slice();shape.setDrawRange(original.drawRange.start,original.drawRange.count);
      shape.morphTargetsRelative=true;
      shape.morphAttributes.position=[new THREE.Float32BufferAttribute(tissueTapOffsets(original.attributes.position,original.attributes.normal),3)];
      geometries.set(original,shape);
      original.addEventListener('dispose',()=>shape.dispose());
    }
    rec={original,shape,oldInfluences:mesh.morphTargetInfluences,oldDictionary:mesh.morphTargetDictionary};
    state.meshes.set(mesh,rec);mesh.geometry=shape;mesh.updateMorphTargets();return rec;
  }
  return {
    set(rows){
      const previous=levels.size;
      levels.clear();
      for(const row of rows||[]){
        if(row.actionId!=null || typeof row.targetMuscleId!=='string')continue;
        const q=tissueTapFraction(row.ageS,row.halfS);
        if(q>0)levels.set(row.targetMuscleId,Math.max(q,levels.get(row.targetMuscleId)||0));
      }
      if (!previous && !levels.size) return false;
      for(const [id,state] of states)if(!levels.has(id)){clearMesh(state);states.delete(id);}
      for(const [id,q] of levels){
        const actual=resolve(id);if(!actual)continue;
        let state=states.get(id);
        if(!state){state={meshes:new Map()};states.set(id,state);}
        state.q=q;state.kind=actual.swell?'source-weighted belly':'central surface';
        if(actual.swell){clearMesh(state);continue;}
        for(const mesh of actual.meshes)if(bind(state,mesh))mesh.morphTargetInfluences[0]=q;
      }
      return Boolean(previous || levels.size);
    },
    amount(id){return levels.get(id)||0;},
    inspect(){return [...states].map(([id,state])=>({id,level:state.q,shape:state.kind,meshes:state.meshes.size}));}
  };
}
