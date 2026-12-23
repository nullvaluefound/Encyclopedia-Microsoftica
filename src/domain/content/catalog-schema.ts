import { z } from '../validation.ts';
import { ComponentSchema, OutcomeSchema, RelationshipSchema, VersionSchema } from './schemas.ts';
import { EvidenceSchema } from './reading-evidence.ts';
import { supportedSource } from './integrity.ts';

const key = z.string().max(44).regex(/^[a-z][a-z0-9-]*$/);
const text = z.string().trim().min(1).max(160);
const prose = z.string().trim().min(20).max(700);
const article = z.strictObject({
  question:text.min(15).endsWith('?'),answer:prose.max(215),context:prose.min(80),experiment:prose.min(40),compare:key,bridge:prose,
});
const exercise = z.strictObject({
  answer:text.max(90),goal:prose.max(240),hint:prose.max(350),why:prose.max(450),
});
const count=z.number().int().min(0).max(11);
// A count omits only trailing arguments. Projections such as slices can
// replace an interior length parameter while still supplying the buffer.
const projected=z.union([count,z.array(text.max(52)).min(1).max(11)]);
const binding=z.strictObject({
  type:text.max(36),result:prose.max(310),
  args:z.array(z.strictObject({
    name:text.max(52),flow:z.enum(['input','output','both','unused']),note:prose.min(15).max(260),
  })).max(12),
  shortened:z.strictObject({
    csharp:projected.optional(),python:projected.optional(),rust:projected.optional(),powershell:projected.optional(),
  }).optional(),
});
const sources = z.array(key).min(1).max(12);
const source = z.strictObject({
  title: text, path: z.string().min(8).max(300)
    .refine(p => /^[a-zA-Z0-9/_.-]+(?:\([a-zA-Z0-9_]+\))?$/.test(p) && !p.includes('..') && supportedSource('https://learn.microsoft.com/en-us/' + p)),
  locator: text,
  accessedAt: z.string().date().optional(),
  updatedAt: z.string().date().optional(),
});
const entry = z.strictObject({
  id: key, name: text, short: text.max(26), layer: ComponentSchema.shape.layer, type: ComponentSchema.shape.componentType,
  aliases: z.array(text).max(12), role: prose, detail: prose, sources, applies: text.optional(),
});
const handoff = z.strictObject({
  from: key, to: key, kind: RelationshipSchema.shape.relationshipType, label: text.min(3),
  explanation: prose, sources, condition: text.max(120).optional(),
});
const check = z.strictObject({
  outcome:OutcomeSchema,
  title:text, prompt: text, answers: z.tuple([text,text,text]), right: z.number().int().min(0).max(2), why: prose, at: key,
});
const snippet = z.string().min(10).max(2000).regex(/^[\x20-\x7e\n]+$/);
const languageSet = z.strictObject({c:snippet,csharp:snippet,rust:snippet,python:snippet,powershell:snippet});
const extent=z.number().int().min(1).max(4096);
const coordinate=z.number().int().min(0).max(4095);
const rectangle=z.strictObject({left:coordinate,top:coordinate,right:extent,bottom:extent});
const capture=z.strictObject({currentMiB:coordinate,peakMiB:coordinate,privateMiB:coordinate});
const selection=z.number().int().min(0).max(2);
const illustration=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('identity'),chosen:z.literal([0,1,2]),scene:z.enum(['name','size','groups','elevation','profile'])}),
  z.strictObject({kind:z.literal('filecaps'),chosen:z.literal([0,1,2]),scene:z.enum(['flags','size','names','path','identity'])}),
  z.strictObject({kind:z.literal('message'),chosen:z.literal([0,1,2]),scene:z.enum(['flags','peek','branch','dispatch','quit'])}),
  z.strictObject({kind:z.literal('netlist'),chosen:z.literal([0,1,2]),scene:z.enum(['reach','category','domain','cost','plan'])}),
  z.strictObject({kind:z.literal('executable'),chosen:z.literal([0,1,2]),scene:z.enum(['binary','path','lookup','bytes','version'])}),
  z.strictObject({kind:z.literal('schedtime'),chosen:z.literal([0,1,2]),scene:z.enum(['owner','boost','affinity','thread','total'])}),
  z.strictObject({kind:z.literal('userdesk'),chosen:z.literal([0,1,2]),scene:z.enum(['group','console','station','thread','name'])}),
  z.strictObject({kind:z.literal('objevent'),chosen:z.literal([0,1,2]),scene:z.enum(['create','open','identity','array','close'])}),
  z.strictObject({kind:z.literal('driverio'),chosen:z.literal([0,1,2]),scene:z.enum(['owner','lower','fields','buffer','complete'])}),
  z.strictObject({kind:z.literal('launch'),chosen:z.literal([0,1,2]),scene:z.enum(['flags','pid','tid','handle','strings','temp'])}),
  z.strictObject({kind:z.literal('asyncread'),chosen:z.literal([0,1,2]),scene:z.enum(['poll','cancel','batch'])}),
  z.strictObject({kind:z.literal('wintree'),chosen:z.literal([0,1,2]),scene:z.enum(['parent','owner','ancestor','child','item'])}),
  z.strictObject({kind:z.literal('bitview'),chosen:z.literal([0,1,2]),scene:z.enum(['system','guest','wow','session'])}),
  z.strictObject({kind:z.literal('vmdata'),chosen:z.literal([0,1,2]),scene:z.enum(['state','cpu','ram','summary','heartbeat'])}),
  z.strictObject({kind:z.literal('sharepath'),chosen:z.literal([0,1,2]),scene:z.enum(['root','compare','drive','name','remote'])}),
  z.strictObject({kind:z.literal('filelist'),chosen:z.literal([0,1,2]),scene:z.enum(['first','next','extension','order','close'])}),
  z.strictObject({kind:z.literal('gdiset'),chosen:z.literal([0,1,2]),scene:z.enum(['rectangle','combine','point','box','offset'])}),
  z.strictObject({kind:z.literal('httpbody'),chosen:z.literal([0,1,2]),scene:z.enum(['receive','capacity','repeat','ready','reading'])}),
  z.strictObject({kind:z.literal('pageset'),chosen:z.literal([0,1,2]),scene:z.enum(['units','span','resident','retained','headroom'])}),
  z.strictObject({kind:z.literal('bitmapview'),chosen:z.literal([0,1,2]),scene:z.enum(['frames','size','crop','scale','turn'])}),
  z.strictObject({kind:z.literal('remoteview'),chosen:z.literal([0,1,2]),scene:z.enum(['dimensions','depth','status','fit','resize'])}),
  z.strictObject({kind:z.literal('accessview'),chosen:z.literal([0,1,2]),scene:z.enum(['owner','presence','capacity','entry','generic'])}),
  z.strictObject({kind:z.literal('psview'),chosen:z.literal([0,1,2]),scene:z.enum(['wrap','base','find','count','drain'])}),
  z.strictObject({kind:z.literal('pnpview'),chosen:z.literal([0,1,2]),scene:z.enum(['up','first','next','id','property'])}),
  z.strictObject({kind:z.literal('eventflow'),chosen:z.literal([0,1,2]),scene:z.enum(['levels','bits','layout','metadata','field'])}),
  z.strictObject({kind:z.literal('shellinfo'),chosen:z.literal([0,1,2]),scene:z.enum(['array','attributes','forms','keys','values'])}),
  z.strictObject({kind:z.literal('textflow'),chosen:z.literal([0,1,2]),scene:z.enum(['box','spaces','breaking','runs','caret'])}),
  z.strictObject({kind:z.literal('pointerlab'),chosen:z.literal([0,1,2]),scene:z.enum(['cursor','offset','targets','timing','tracking'])}),
  z.strictObject({kind:z.literal('nativeops'),chosen:z.literal([0,1,2]),scene:z.enum(['text','conversion','status','wait','version'])}),
  z.strictObject({kind:z.literal('metrics'),chosen:z.literal([0,1,2]),scene:z.enum(['query','validity','rate','format','stats'])}),
  z.strictObject({kind:z.literal('webhost'),chosen:z.literal([0,1,2]),scene:z.enum(['bindings','apps','folders','pools','queue'])}),
  z.strictObject({kind:z.literal('manifest'),chosen:z.literal([0,1,2]),scene:z.enum(['names','version','target','family','app'])}),
  z.strictObject({kind:z.literal('scheduler'),chosen:z.literal([0,1,2,3]),scene:z.enum(['rules','days','period','instances','states'])}),
  z.strictObject({kind:z.literal('calendar'),chosen:z.literal([0,1,2]),scene:z.enum(['dates','patterns','years','awake'])}),
  z.strictObject({kind:z.literal('service'),chosen:z.literal([0,1,2]),scene:z.enum(['names','startup','delay','progress','controls'])}),
  z.strictObject({kind:z.literal('raster'),chosen:z.literal([0,1,2]),scene:z.enum(['levels','samples','port','clip','draw'])}),
  z.strictObject({kind:z.literal('subsystem'),chosen:z.literal([0,1,2]),scene:z.enum(['registered','version','scope','mount','environment'])}),
  z.strictObject({kind:z.literal('instrument'),chosen:z.literal([0,1,2]),scene:z.enum(['names','origin','qualifiers','query','batch'])}),
  z.strictObject({kind:z.literal('term'),chosen:z.literal([0,1,2]),scene:z.enum(['arguments','streams','peek','read'])}),
  z.strictObject({kind:z.literal('display'),chosen:z.literal([0,1,2]),scene:z.enum(['bounds','client','point','rect','work'])}),
  z.strictObject({kind:z.literal('journal'),chosen:z.literal([0,1,2]),scene:z.enum(['channel','publisher','batch','fields','message'])}),
  z.strictObject({kind:z.literal('geometry'),chosen:z.literal([0,1,2]),scene:z.enum(['layout','entry','span','length','sectors'])}),
  z.strictObject({kind:z.literal('setup'),chosen:z.literal([0,1,2]),scene:z.enum(['features','parent','summary','recovery'])}),
  z.strictObject({kind:z.literal('storage'),chosen:z.literal([0,1,2,3]),scene:z.enum(['cache','fields','holes','time','shadow','queue','endpoint','pipe','reports'])}),
  z.strictObject({kind:z.literal('fabric'),chosen:z.literal([0,1,2,3]),scene:z.enum(['records','address','mapping','url','ports','display','condition'])}),
  z.strictObject({kind:z.literal('bridge'),chosen:z.literal([0,1,2,3]),scene:z.enum(['apartment','rights','types','mapping','contract','operation'])}),
  z.strictObject({kind:z.literal('desktop'),chosen:z.literal([0,1,2,3]),scene:z.enum(['queue','mask','folder','key','feature','filters','clip','effect','notification'])}),
  z.strictObject({kind:z.literal('text'),chosen:z.literal([0,1,2]),scene:z.enum(['bstr','latin','wide','form','ordinal','number','local'])}),
  z.strictObject({kind:z.literal('work'),chosen:z.literal([0,1,2]),scene:z.enum(['priority','exit','handle','mutex','section','slots','wait','queue','level','direction'])}),
  z.strictObject({kind:z.literal('system'),chosen:z.literal([0,1,2]),scene:z.enum(['drive','flags','service','startup','update','architecture','log','ticks'])}),
  z.strictObject({kind:z.literal('automation'),chosen:z.literal([0,1,2]),scene:z.enum(['property','pattern','toggle','selection','range'])}),
  z.strictObject({kind:z.literal('managed'),chosen:z.literal([0,1,2]),scene:z.enum(['version','context','promotion','counts','bytes'])}),
  z.strictObject({kind:z.literal('paths'),chosen:z.literal([0,1,2]),scene:z.enum(['resolve','join','mount','guid','list'])}),
  z.strictObject({kind:z.literal('settings'),chosen:z.literal([0,1,2]),scene:z.enum(['view','counts','list','expand','notify'])}),
  z.strictObject({kind:z.literal('networking'),chosen:z.literal([0,1,2]),scene:z.enum(['startup','format','receive','url'])}),
  z.strictObject({kind:z.literal('energy'),chosen:z.literal([0,1,2]),
    scene:z.enum(['state','plan','timeout','counts','notice'])}),
  z.strictObject({kind:z.literal('printing'),chosen:z.literal([0,1,2]),
    scene:z.enum(['paper','area','submission','printer'])}),
  z.strictObject({kind:z.literal('jobs'),chosen:z.literal([0,1,2,3])}),
  z.strictObject({kind:z.literal('communication'),chosen:z.literal([0,1,2]),
    scene:z.enum(['pipe','mail','copy','identity','address'])}),
  z.strictObject({kind:z.literal('media'),chosen:z.literal([0,1,2]),
    scene:z.enum(['mix','packets','sessions','bitmap','clip'])}),
  z.strictObject({kind:z.literal('controls'),chosen:z.literal([0,1,2]),
    scene:z.enum(['visual','arrange','callback','affinity','binding'])}),
  z.strictObject({kind:z.literal('cycle'),interval:z.union([z.literal(15),z.literal(30),z.literal(60)])}),
  z.strictObject({kind:z.literal('replicas'),chosen:selection,fields:z.array(z.strictObject({
    attribute:text.max(24),name:text.max(18),value:text.max(24),included:z.boolean(),
  })).length(3)}),
  z.strictObject({kind:z.literal('directory'),chosen:selection,samples:z.array(z.strictObject({
    unit:text.max(14),label:text.max(16),identity:text.max(8),
  })).length(3)}),
  z.strictObject({kind:z.literal('branches'),chosen:selection,hub:text.max(12),sites:z.array(z.strictObject({
    name:text.max(14),cost:extent,
  })).length(3)}),
  z.strictObject({kind:z.literal('property'),name:text.max(24),many:z.boolean(),values:z.array(text.max(15)).min(1).max(6)}),
  z.strictObject({kind:z.literal('topology'),relation:z.enum(['cache','core','package'])}),
  z.strictObject({kind:z.literal('processors'),scope:z.enum(['first','second','all','absent']),
    sizes:z.tuple([z.number().int().min(1).max(64),z.number().int().min(1).max(64)])}),
  z.strictObject({kind:z.literal('residency'),chosen:selection,captures:z.tuple([capture,capture,capture])}),
  z.strictObject({kind:z.literal('pools'),field:z.enum(['paged','nonpaged','total']),paged:extent,nonpaged:extent}),
  z.strictObject({kind:z.literal('reservation'),committed:z.boolean()}),
  z.strictObject({kind:z.literal('client'),width:extent,height:extent}),
  z.strictObject({kind:z.literal('update'),width:extent,height:extent,tiles:z.array(rectangle).max(6)}),
  z.strictObject({kind:z.literal('dpi'),dip:extent,dpi:extent}),
  z.strictObject({kind:z.literal('tree'),items:z.array(z.strictObject({
    name:text.max(20),parent:z.number().int().min(-1).max(5),highlight:z.boolean(),
  })).min(1).max(6)}),
  z.strictObject({kind:z.literal('quantity'),unit:text.max(14),count:coordinate,total:coordinate.nullable(),label:text.max(26)}),
  z.strictObject({kind:z.literal('schedule'),times:z.array(text.max(12)).min(2).max(4),
    unit:text.max(16),shown:z.array(z.number().int().min(0).max(3)).min(1).max(4)}),
  z.strictObject({kind:z.literal('queue'),running:z.number().int().min(1).max(4),queued:z.number().int().min(1).max(4),cancel:z.boolean()}),
  z.strictObject({kind:z.literal('transport'),stream:z.boolean(),messages:z.tuple([text.max(5),text.max(5)])}),
]);
const variant = z.strictObject({
  label: text, value: z.string().min(1).max(90).regex(/^[\x20-\x7e]+$/),
  status: text, output: text, explanation: prose, focus: key,
  illustration:illustration.optional(),
  diagram:z.array(z.strictObject({
    label:text.max(26),cells:z.array(text.max(32)).min(1).max(8),active:z.array(z.number().int().min(0).max(7)).max(8),
  })).min(1).max(4).optional(),
});
// Numeric controls are bounded teaching models with fixed, reviewed constants.
// Presets remain examples. Each integer in the specified interval has a defined outcome.
const numeric = <K extends string,L extends number,H extends number>(kind:K,min:L,max:H) =>
  z.strictObject({kind:z.literal(kind),min:z.literal(min),max:z.literal(max)});
const paired = <K extends string,L extends number,H extends number,N extends string,A extends number,B extends number,D extends number>(
  kind:K,min:L,max:H,name:N,floor:A,ceiling:B,initial:D
) => numeric(kind,min,max).extend({factor:z.strictObject({
  name:z.literal(name),min:z.literal(floor),max:z.literal(ceiling),initial:z.literal(initial),
})});
const calculation = z.union([
  numeric('sysdir',1,32),
  paired('slice',1,32,'byte offset',0,32,24),
  numeric('overlap',0,60),
  numeric('uptime',1,4096),
  numeric('cells',1,24),
  numeric('port',0,65535),
  numeric('margin',1,4096),
  paired('span',1,8192,'page offset',0,4095,4080),
  numeric('failure',1,12),
  numeric('label',2,16),
  paired('taskbar',0,40,'total tiles',40,200,40),
  numeric('array',0,12),
  numeric('stream',1,8),
  numeric('clusters',1,4096),
  paired('delay',1,10000,'period in ms',0,5000,0),
  numeric('read',1,512),numeric('pages',1,256),numeric('peek',1,8),
  numeric('wait',0,100),numeric('capacity',1,4),numeric('threshold',0,100),
  numeric('guest',1,64),numeric('interval',1,10000000),
  numeric('release',1,8),numeric('audio',1,480),
  numeric('package',1,64),
  numeric('view',0,128),numeric('packet',0,50),numeric('quota',1,40),
  paired('heap',1,512,'bytes per record',1,256,24),numeric('region',0,7),
  numeric('text',1,6),numeric('refresh',1,4),
  numeric('utc',0,86400),
]);
const lab = z.strictObject({
  title: text, call: text, at: key, task: prose, assumption: prose, parameter: text, sources,
  guide:z.strictObject({input:prose,result:prose}),
  calculation:calculation.optional(),helper:z.boolean().optional(),
  templates: languageSet, options: z.array(variant).min(2).max(6),
});
const chapter = z.strictObject({
  id: key, label:text, title:text, group: z.enum(['Foundations','Applications','System','Infrastructure','Devices']),
  focus:key, description:prose, model:prose, limit:prose, scope:text,
  steps:z.array(handoff).min(2).max(15), end:prose, extra:z.array(handoff).max(28),
  terms:z.array(z.strictObject({name:text,definition:prose,at:key})).min(1).max(8),
  checks:z.array(check).min(2).max(6), lab,
});
const op=z.enum(['seek','read','signalManual','checkManual','resetManual','signalAuto','checkAuto','resetAuto',
  'take','release','sta','mta','leave','move','line','position','count','peek','pop',
  'packetCount','acquirePacket','releasePacket','beginDoc','openPage','pageLabel','closePage','finishDoc','allocA','sizeA','freeA','allocB','sizeB','freeB','enterLock','leaveLock','commitPage','uncommitPage','readPage','getPosted','translateKey','sendPosted',
  'previewPipe','readPiece','slotRead','slotError','slotSet','slotFree','batchNext','releaseRow','getView','keepView','dropOriginal','dropView','markRect','readBounds','openPaint','closePaint','takeSample','showRate',
  'nodeParent','nodeChild','nodeNext','pollLock','dropLock','getLow','getHigh','arrayItem','newText','countText','scanText','freeText','jobCount','pauseJob','resumeJob','hideJob','setWrap','textMetrics',
  'fileFirst','fileNext','fileError','fileEnd',
  'receiveReply','readyBytes','readReply','endReply',
  'beginClip','borrowClip','holdClip','dropClip','checkClip','finishClip',
  'lookupRes','sizeRes','loadRes','viewRes',
  'peekLoop','askExit','readLoop',
  'startClock','waitClock','stopClock',
  'claimPower','dropPower','closePower',
  'sendStatus','seeStatus',
  'keyInfo','valueAt','keyEnd',
  'takeEvents','closeEvent','eventError','endQuery',
  'mixShape','shapeBounds','hitShape',
  'toLocal','tileHit','toDesktop',
  'openWinsock','closeWinsock',
  'readProperty','clearProperty',
  'registerView','newView','renameView','showView','checkView','measureView','destroyView','releaseView',
  'openViewer','readViewerPid','closeViewer',
  'startChild','closePrimary','waitChild','statusChild','closeChild',
  'startWorker','idWorker','ownerWorker','waitWorker','statusWorker','closeWorker',
  'timeWorker','timeJob',
  'drainObjects','pushObject','finishObjects',
    'openBook','readBook','closeBook',
    'reservePair','commitOne','inspectPage','dropOne','releasePair',
    'openSetting','sizeSetting','readSetting','closeSetting',
    'receiveWord','endStream',
]);
const instruction=z.strictObject({op,args:z.array(z.number().int().min(0).max(12)).max(2)});
const program=z.strictObject({
  id:key, model:z.enum(['cursor','events','semaphore','apartment','pen','records','capture','printing','heap','critical','pages','messages','pipe','slots','batches','references','paint','rate','walk','ownership','bounds','strings','indicator','lines',
    'folder','response','board','moduleData','quit','clock','power','reports','settings','recordsHeld','shapes','coordinates','startup','properties','viewLife','childRun','workerRun','processHandles','accounting','collection',
    'sharedRead','reservation','settingRead','streamEnd']),
  title:text,description:prose,goal:prose,hint:prose,assumption:prose,
  starter:z.array(instruction).min(1).max(16),solution:z.array(instruction).min(1).max(16),
  calls:z.array(z.strictObject({
    op,name:z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/).max(48),component:key,sources,label:text,guidance:prose,
    fields:z.array(z.strictObject({
      name:text,min:z.number().int().min(0).max(12),max:z.number().int().min(1).max(12),value:z.number().int().min(0).max(12),
    })).max(2),templates:languageSet,
  })).min(1).max(8),
});
export type Program=z.infer<typeof program>;
export type Instruction=z.infer<typeof instruction>;
export type Operation=Instruction['op'];
const scene=z.strictObject({
  topic:key,event:z.string().max(48).regex(/^(?:[0-9]{2}b?-)?[a-z][a-z0-9-]*$/),label:text.max(35),body:prose.min(35).max(270),
  preset:text.optional(),operation:op.optional(),
});
const ending=z.strictObject({
  name:text.max(34),steps:z.array(scene).min(2).max(4),
});
const story=z.strictObject({
  id:key,title:text.max(45),question:text.endsWith('?'),premise:prose.max(240),decision:text.endsWith('?'),
  start:z.array(scene).min(3).max(5),paths:z.tuple([ending,ending]),
});
export type Story=z.infer<typeof story>;
export type Scene=z.infer<typeof scene>;

const location=z.enum([
  'desk','lease','dns','studio','hub','dfs','files','web','broker','session','host','guest','first','second','branch','upstream',
]);
const officeStep=z.strictObject({
  host:location,topic:key,component:key,preset:text.max(90),
  heading:text.max(42),body:prose.max(248),sources,
});
const officeCase=z.strictObject({
  label:text.max(28),keywords:z.array(text.max(60)).min(1).max(6),answer:prose.max(120),steps:z.array(officeStep).min(3).max(6),
});
const scenario=z.strictObject({
  id:key,keywords:z.array(text.max(60)).min(1).max(6),title:text.max(44),question:text.endsWith('?'),premise:prose.max(270),contrast:prose.max(300),
  variants:z.tuple([officeCase,officeCase]),
});
export type OfficeScenario=z.infer<typeof scenario>;
export type OfficeStep=z.infer<typeof officeStep>;
export type StationId=OfficeStep['host'];

const systemFile=z.strictObject({
  name:z.string().max(80).regex(/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:exe|dll|sys|efi|msc|drv|wim|h|lib)$/i),
  kind:z.enum(['startup','program','library','driver','assembly','contract','console','data','image','header','include','link']),
  topic:key,component:key,summary:prose.max(300),sources,
  uses:z.array(z.strictObject({topic:key,source:key,op:op.optional()})).max(512),
});
export type SystemFile=z.infer<typeof systemFile>;

// Complete, fixed source listings are stored as inert text. The reader
// never passes the full program to a language adapter.
const blocks=z.array(z.string().min(8).max(2600).regex(/^[\x20-\x7e\n]+$/)).min(3).max(6);
const listing=z.strictObject({
  topic:key,title:text.max(96),summary:prose.max(320),caveat:prose.max(380),sources,
  steps:z.array(z.strictObject({title:text.max(48),note:prose.max(360)})).min(3).max(6),
  results:z.array(z.strictObject({
    text:text.max(96),preset:text.max(90).optional(),
    difference:z.strictObject({model:text.max(96),why:prose.max(230)}).optional(),
  })).min(1).max(6),
  code:z.strictObject({c:blocks,csharp:blocks,rust:blocks,python:blocks,powershell:blocks}),
});
export type Listing=z.infer<typeof listing>;

export const CatalogSchema = z.strictObject({
  schema:z.literal(1), version:VersionSchema, reviewed:z.string().date(),
  sources:z.record(key,source), entries:z.array(entry).min(1).max(2100),
  articles:z.record(key,article),
  practice:z.record(key,exercise),
  bindings:z.record(key,binding),
  programs:z.array(program).max(64),
  stories:z.array(story).max(32),
  infrastructure:z.array(scenario).max(24),
  files:z.array(systemFile).max(300),
  listings:z.array(listing).max(48), evidence:EvidenceSchema,
  chapters:z.array(chapter).min(1).max(375),
  curriculum:z.array(z.strictObject({
    title:text, summary:prose, topics:z.array(key).min(2).max(12),
    transitions:z.array(prose).max(11),
  })).min(1).max(75),
  contents:z.array(z.strictObject({
    id:key,title:text,sections:z.array(z.strictObject({
      title:text,topics:z.array(key).min(1).max(20),
    })).min(1).max(16),
  })).min(1).max(20),
  overview:z.array(z.array(key).min(1).max(6)).length(6),
});
export type WindowsCatalog = z.infer<typeof CatalogSchema>;
export type CallGuide = z.infer<typeof binding>;
export type Chapter = WindowsCatalog['chapters'][number];
export type Lab = Chapter['lab'];
export type LabOption = Lab['options'][number];
export type Illustration = NonNullable<LabOption['illustration']>;
export type Handoff = Chapter['steps'][number];
export const labLanguages = ['c','csharp','rust','python','powershell'] as const;
