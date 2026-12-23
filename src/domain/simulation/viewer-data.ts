export const callers=[
  {name:'UI',pid:2400,tid:3120},
  {name:'worker',pid:2400,tid:3124},
  {name:'helper',pid:7600,tid:7612},
] as const;

// A fixed snapshot. The only successful OpenProcess request is the viewer's
// own limited query. The simulated handle has no meaning outside this table.
export const processRequests=[
  {pid:callers[0].pid,target:'Viewer',error:0,code:'',handle:'0x40'},
  {pid:0,target:'Idle',error:87,code:'ERROR_INVALID_PARAMETER',handle:null},
  {pid:callers[2].pid,target:'Helper',error:5,code:'ERROR_ACCESS_DENIED',handle:null},
] as const;
