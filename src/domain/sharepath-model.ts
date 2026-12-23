import type {Drawing} from './illustration.ts';

export const server='\\\\classroom.invalid';
export const books=server+'\\books';
export const art=server+'\\art';
export const map='\\Maps\\atlas.txt';
export const draft='\\Drafts\\future.txt';
const notes='\\Notes\\index.txt';
export const documents=[books+map,books+draft,null] as const;
export const forms=[server,books,books+map] as const;
export const pairs=[[books+map,books+notes],[books+map,art+notes],[books,books+notes]] as const;
export const drives=['R:','S:','T:'] as const;
export const statusCodes=['NO_ERROR','ERROR_CONNECTION_UNAVAIL','ERROR_NOT_CONNECTED'] as const;

// Small teaching set of conventional paths. No attempt to parse arbitrary names.
export function parts(path:string){
  const [host,share,...tail]=path.slice(2).split('\\');
  return {host:host?'\\\\'+host:'',share:share?'\\'+share:'',tail:tail.length?'\\'+tail.join('\\'):''};
}
export function sharepathResult({scene,chosen}:Drawing<'sharepath'>){
  switch(scene){
    case 'root':{
      const {share,tail}=parts(forms[chosen]);
      return !share?'FALSE · server only':tail?'FALSE · below share':'TRUE · server and share';
    }
    case 'compare':{
      const [a,b]=pairs[chosen];
      const left=parts(a),right=parts(b);
      if(!left.tail)return 'FALSE · bare first share';
      return left.host===right.host&&left.share===right.share?'TRUE · both on books':'FALSE · books and art';
    }
    case 'drive':return statusCodes[chosen]+(chosen===0?' · books':'');
    case 'name':return documents[chosen]??statusCodes[2];
    case 'remote':return 'SMB · '+((chosen&2)?'offline cache':(chosen&1)?'loopback':'neither flag');
  }
}
