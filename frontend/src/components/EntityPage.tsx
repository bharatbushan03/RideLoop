import React,{useState} from 'react'
import {Plus} from 'lucide-react'
import {DataTable,PageHeader,Modal,Confirm,Badge,useToast,Timeline,Field,Col} from './ui'
// Generic management page: table + detail drawer + status change with confirmation + optional create modal
export default function EntityPage({title,sub,data,cols,filters,searchKeys,noun,statuses=['Active','Suspended'],createFields,embedded,extra}:any){
 const [rows,setRows]=useState<any[]>(data),[sel,setSel]=useState<any>(null),[conf,setConf]=useState<any>(null),[add,setAdd]=useState(false),toast=useToast()
 const setStatus=(r:any,s:string)=>{setRows(x=>x.map(y=>y.id===r.id?{...y,status:s}:y));setSel((v:any)=>v&&v.id===r.id?{...v,status:s}:v);toast(`${noun} ${s.toLowerCase()}.`)}
 const [on,off]=statuses
 const body=<>
  <DataTable embedded={embedded} rows={rows} cols={cols} filters={filters} searchKeys={searchKeys} onRow={setSel} actions={(r:any)=>r.status===off?
   <button className="btn !px-2 !py-1" onClick={()=>setConf({r,s:on})}>{on==='Active'?'Activate':on}</button>:
   <button className="btn !px-2 !py-1 text-red-700" onClick={()=>setConf({r,s:off})}>{off==='Suspended'?'Suspend':off}</button>}/>
  {sel&&<Modal side title={`${noun} details`} onClose={()=>setSel(null)}>
   <dl className="space-y-2 text-sm">{Object.entries(sel).map(([k,v]:any)=><div key={k} className="flex justify-between gap-3 border-b pb-1"><dt className="capitalize text-slate-500">{k}</dt><dd className="text-right">{k==='status'?<Badge s={v}/>:String(v)}</dd></div>)}</dl>
   {extra&&<div className="mt-4">{extra(sel)}</div>}
   <h3 className="mb-2 mt-5 font-medium">Activity</h3><Timeline items={['Record created','Profile updated','Last status: '+sel.status]}/></Modal>}
  {conf&&<Confirm danger={conf.s!==on} title={`Change status to ${conf.s}?`} text={`Are you sure you want to set this ${noun.toLowerCase()} to ${conf.s}? (Demo only: changes live in browser memory.)`} onOk={()=>setStatus(conf.r,conf.s)} onClose={()=>setConf(null)}/>}
  {add&&<Modal title={`Add ${noun}`} onClose={()=>setAdd(false)}><div className="space-y-3">{createFields?.map((f:string)=><Field key={f} label={f}><input className="inp"/></Field>)}</div><div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={()=>setAdd(false)}>Cancel</button><button className="btn btn-p" onClick={()=>{setAdd(false);toast(`${noun} created.`)}}>Save</button></div></Modal>}</>
 if(embedded)return body
 return <><PageHeader title={title} sub={sub}>{createFields&&<button className="btn btn-p" onClick={()=>setAdd(true)}><Plus size={16}/>Add {noun.toLowerCase()}</button>}</PageHeader>{body}</>}
