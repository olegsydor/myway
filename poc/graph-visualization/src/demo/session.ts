import {createDemoStore, emptyMap} from './store.ts'
import {sampleMap} from './sample.ts'

let store = createDemoStore(sampleMap())
export function replaceDemo(empty:boolean) {
  store = createDemoStore(empty ? emptyMap() : sampleMap())
}
export function demoRequest(path:string, init:RequestInit) {
  return store(path,init)
}
