import type { LearningStateRepository, Snapshot } from '../../application/ports.ts';
import type { Atlas } from '../../domain/atlas.ts';
import { type Envelope, type Study, restore } from '../../domain/learning.ts';

// A standalone file has no dependable storage origin. Never open a database
// or a cross-tab channel. Reuse the checked server-edition interchange format.
export class PortableLearning implements LearningStateRepository {
  private readonly atlas:Atlas;
  private revision=0;
  private current:Snapshot={mode:'portable',message:'',data:null};
  constructor(atlas:Atlas){this.atlas=atlas;}
  async load(){return this.current;}
  inspect(study:Study):Envelope{
    const {directory,pack,manifest}=this.atlas;
    if(!directory.catalog)throw new Error('The portable atlas requires a catalog.');
    return {schemaVersion:2,revision:this.revision,updatedAt:this.current.data?.updatedAt??new Date().toISOString(),
      packId:pack.packId,packVersion:pack.version,packDigest:manifest.digest,
      catalogVersion:directory.catalog.version,digest:directory.digest,study};
  }
  async save(study:Study){
    const data={...this.inspect(study),revision:this.revision+1,updatedAt:new Date().toISOString()};
    if(!restore(this.atlas,data).ok)return {ok:false,snapshot:{...this.current,message:'This change could not be verified. Export your work before leaving.'}};
    this.revision=data.revision;
    this.current={...this.current,message:'',data};
    return {ok:true,snapshot:this.current};
  }
  replace(study:Study){return this.save(study);}
  async reset(){
    this.current={...this.current,message:'',data:null};
    this.revision=0;
    return {ok:true,snapshot:this.current};
  }
  subscribe(){return ()=>{};}
}
