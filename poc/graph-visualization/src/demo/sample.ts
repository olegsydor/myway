import {emptyMap} from './store.ts'
import {layoutPoint} from '../react-flow/mapGeometry.ts'

// Card centres in Main and Two threads. Follow Ben across the top and Oksana below.
const cards: [string,string,number,number,number,number,string,string?][] = [
  ['A leaky roof','story',-500,0,-520,-145,'It started raining on my maths book. Mrs Green put a wastebasket on my chair and sent me to the only free seat. I remember thinking I’d got the worst seat in the room.','September 2006'],
  ['A shared desk','event',-245,0,-260,-145,'Ben drew a line down the middle of the desk. By lunch we’d turned it into a road with a roundabout, a petrol station and a very small zoo.'],
  ['Ben Walker','person',10,0,0,-145,'My best friend at school. He could draw a horse in one line. I could draw the fence. We spent most of that year passing a pencil back and forth.'],
  ['The move north','event',265,0,260,-145,'Ben’s family moved away in July. At first we wrote every week. Then just at Christmas. I can’t remember which of us wrote last.','July 2009'],
  ['Woodworking','hobby',520,0,520,-145,'I found out years later that Ben spent his first summer up north in his grandfather’s shed, making little animals out of offcuts.'],
  ['An apprenticeship','event',865,0,780,-145,'He took a wooden horse to his interview. They asked him to come back on Monday with a pair of work boots.','2014'],
  ['The old mill','place',1150,0,780,-20,'When the workshop moved back to our town, Ben came with it. They took the top floor of the old mill, just across the bridge.','2018'],
  ['The blue door','story',1150,170,780,110,'Both hands full of menus, I knocked with my elbow. Two quick taps, a pause, then one more. From the other side came two taps back. “Oksana?” Ben knew it was me before he opened the door.','June 2018'],
  ['Iryna Bondar','person',-245,170,-260,110,'Ben introduced me to Iryna at our desk. She wanted the two of us to draw a map for the school paper. She’s still the first person I call when I have news.'],
  ['The school paper','project',10,170,0,110,'I drew the streets. Ben drew the animals. Iryna added a key explaining which teachers were most likely to give you homework. We printed twelve copies.'],
  ['My first job','event',265,170,260,110,'Iryna told me the print shop needed help on Saturdays. I brought our old school paper to the interview. They hired me to make deliveries.','May 2018'],
  ['A rush order','event',865,170,520,110,'Sixty menus for a café opening tomorrow. The café had no letterbox yet. A note on the glass said, “Leave upstairs, blue door.”'],
  ['Oksana Koval','person',-500,170,-520,-20,'This is my map. I started with my first job. Half an hour later I was trying to remember the name of my maths teacher.'],
  ['Mrs Green','person',-245,-155,-260,-270,'She let us keep our seats after the roof was fixed. I wonder if she knew how much that meant.'],
  ['Our secret knock','story',10,-155,0,-270,'Two quick taps, a pause, then one more. It meant “Are you there?” Two taps back meant yes. We practised under the desk until we could do it without looking at each other.'],
  ['The last postcard','story',265,-155,260,-270,'A lighthouse on the front. On the back, a drawing of our old desk, right down to the bit of gum stuck underneath.'],
  ['A wooden horse','project',520,-155,520,-270,'The first one had one leg shorter than the others. Ben said it was resting.'],
  ['Arthur Walker','person',865,-155,780,-270,'Ben’s grandfather. He saved the ends of every piece of wood in a biscuit tin.'],
  ['Olena Koval','person',-500,480,-520,110,'Mum kept a box of things I left behind when I moved out. She called it the archive.'],
  ['The archive','story',-245,480,-520,245,'Inside a shoebox marked WINTER GLOVES I found three school reports, a bus ticket and a tiny folded map. The zoo was still there.'],
  ['Riverside School','organization',10,480,-260,245,'There was a bell at the front gate and a hole in the fence at the back. We mostly used the hole.'],
  ['Saturday Press','organization',265,480,260,245,'One printing press, two bicycles and a kettle that never quite boiled.'],
  ['Sam Reed','person',520,480,520,245,'My manager. He knew every shortcut in town and never once gave me the fastest one.'],
  ['The footbridge','place',865,480,520,375,'I used to stop halfway across and watch the rowers pass underneath.'],
  ['Drawing maps','hobby',10,650,0,375,'I still draw little maps for friends who come to visit. The landmarks tend to be trees and good places to buy cake.'],
  ['Pickle','pet',520,650,0,-20,'A terrier with one white eyebrow. I can picture him perfectly. Whose dog was he?'],
  ['A longer way home','story',1150,480,780,375,'We walked home together that evening. At the bridge Ben stopped and drew a horse in the dust on the railing. I drew the fence.'],
]
const links:[number,number,string?,string?][] = [
  [1,2],[2,3,'met_through','I met Ben when Mrs Green moved me to his desk.'],
  [3,4,'connected_to'],[4,5],[5,6],[6,7],[7,8,'connected_to','The workshop was upstairs.'],
  [2,9,'met_through','I met Iryna through Ben at our new desk.'],[9,10,'worked_on'],
  [10,11,'led_to','I took our old paper to the interview.'],[11,12],[12,8],
  [1,13,'connected_to'],[2,14,'connected_to'],[3,15,'connected_to'],[4,16],
  [5,17],[17,18,'connected_to'],[13,19,'family'],[19,20,'connected_to'],
  [10,21,'connected_to'],[11,22,'connected_to'],[22,23,'met_through'],
  [23,24,'told_me_about'],[21,25,'inspired_me'],[8,27],
]

export function sampleMap() {
  const {graph,layouts}=emptyMap()
  graph.nodes=cards.map(([label,type,,,,,description,year],i)=>({
    label,type,description,id:i+1,attributes:year ? {When:year} : {},
  }))
  graph.edges=links.map(([source,target,type='led_to',description=null],i)=>({
    id:i+1,source,target,type,description,attributes:{},
  }))
  graph.meta={nodes_count:cards.length,edges_count:links.length}
  const main=layouts[0]!
  main.positions=cards.map(([, ,x,y],i)=>({node_id:i+1,...layoutPoint(x,y)}))
  main.annotations=[{id:'00000000-0000-4000-8000-000000000001',kind:'rectangle',
    x:-364,y:-245,width:488,height:316,color:'green',fill:'light',border:'thin',name:'The year we shared a desk'}]
  layouts.push({...main,id:2,name:'Two threads',is_default:false,
    positions:cards.map(([, , , ,x,y],i)=>({node_id:i+1,...layoutPoint(x,y)})),
    annotations:[{id:'00000000-0000-4000-8000-000000000002',kind:'text',x:120,y:28,
      color:'gray',size:'large',text:'After school'}]})
  return {graph,layouts}
}
