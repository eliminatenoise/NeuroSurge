import test from 'node:test';
import assert from 'node:assert/strict';
import {bindGamepad, stick} from '../scene/src/ns-gamepad.mjs';
import {createControls, gripInputSources} from '../scene/src/ns-controls.mjs';

function fixture() {
  const view = new EventTarget();
  const pad = {index:0, id:'fixture', mapping:'standard', connected:true, axes:[0,0,0,0], buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  let devices=[pad], mode='game', t=0;
  view.navigator = {getGamepads:()=>devices};
  const base=createControls();
  const grip=gripInputSources(base);
  let state=base.state;
  const actions=[];
  const action=(source, down) => {
    const opts=source==='keyboard' ? undefined : {directGrip:down, releaseGrip:!down, gripSource:source};
    state=down ? grip.keyDown(state,'Space',t,opts) : grip.keyUp(state,'Space',t,opts);
  };
  const controller=bindGamepad({view,scope:()=>mode,perform:(name,value)=>{
    actions.push([name,value]);
    if(name==='grip')action('gamepad',value);
    if(name==='look')state=base.pointerMove(state,value[0],value[1],t);
  }});
  const poll=(ms=16)=>{t+=ms;controller.poll(t);};
  const button=(index,value)=>{pad.buttons[index]={value,pressed:value>=1};};
  const disconnect=()=>{const e=new Event('gamepaddisconnected');Object.defineProperty(e,'gamepad',{value:pad});view.dispatchEvent(e);devices=[];};
  return {view,pad,controller,actions,button,poll,action,disconnect,base,get state(){return state;},mode:value=>{mode=value;},devices:value=>{devices=value;}};
}
test('standard mapping, radial dead zone, signed axes and bounded look response',()=>{
  const f=fixture();f.poll();assert(f.controller.readback().ready);
  f.pad.axes=[0.14,-0.14,0.16,-0.11];f.poll();assert.deepEqual(f.actions,[]);
  f.pad.axes=[1,-1,1,0];f.poll(4000);
  const axes=f.controller.axes({x:0,z:0});assert(Math.abs(Math.hypot(axes.x,axes.z)-1)<1e-8);
  assert.equal(f.actions.find(a=>a[0]==='look')[1][0],24);
  assert.deepEqual(stick(undefined,NaN),[0,0]);
});
test('unmapped and replaced controllers are ignored until standard inputs are neutral',()=>{
  const f=fixture();f.pad.mapping='';f.poll();assert.equal(f.controller.readback().connected,false);
  f.pad.mapping='standard';f.button(7,1);f.poll();f.poll();assert.equal(f.actions.length,0);
  f.button(7,0);f.poll();f.button(7,0.52);f.poll();assert.equal(f.state.keys.Space,false);
  f.button(7,0.56);f.poll();assert.equal(f.state.keys.Space,true);
  const replacement={...f.pad,id:'new'};f.devices([replacement]);f.poll();
  assert.equal(f.state.keys.Space,false);assert.equal(f.controller.readback().ready,false);
});
test('all three grip owners can overlap and only the last lift releases',()=>{
 for(const order of [['touch','keyboard','gamepad'],['gamepad','touch','keyboard'],['keyboard','gamepad','touch']]){
  const f=fixture();f.poll();
  for(const source of order) {
    if(source==='gamepad'){f.button(7,1);f.poll();}else f.action(source,true);
  }
  assert.equal(f.state.keys.Space,true);
  const pre=f.state.events.filter(e=>e.type==='grasp'&&e.down).length;
  assert.equal(pre,1);
  for(const [i,source] of order.entries()){
    if(source==='gamepad')f.disconnect();else f.action(source,false);
    assert.equal(f.state.keys.Space,i<2);
  }
  assert.equal(f.state.events.filter(e=>e.type==='grasp'&&!e.down).length,1);
 }
});
test('touch, keyboard and controller sum before saturation; cancellation clears only pad ownership',()=>{
  const f=fixture();f.poll();f.pad.axes=[-1,0,0,0];f.poll();
  assert.deepEqual(f.controller.axes({x:1,z:0},{x:1,z:1}),{x:1,z:1});
  f.action('touch',true);f.button(7,1);f.poll();f.mode('inactive');f.poll();
  assert.equal(f.state.keys.Space,true);assert.deepEqual(f.controller.axes({x:1,z:0}),{x:1,z:0});
  f.mode('game');f.poll();assert.equal(f.controller.readback().ready,false);
  f.action('touch',false);assert.equal(f.state.keys.Space,false);
});
test('buttons act once per press, static controls map to existing game actions, menu requires neutral',()=>{
 const f=fixture();f.poll();
 const names={0:'activate',1:'pause',2:'info',3:'view',4:'previousLimb',5:'nextLimb',9:'pause',12:'up',13:'down',14:'previous',15:'next'};
 const earlier=f.actions.length;f.button(10,1);f.poll();f.button(10,0);f.poll();assert.equal(f.actions.length,earlier);
 for(const [i,name] of Object.entries(names)){
  const n=f.actions.length;f.button(+i,1);f.poll();f.poll();
  assert.deepEqual(f.actions.slice(n).map(a=>a[0]),[name]);f.button(+i,0);f.poll();
 }
 f.button(8,1);f.button(6,1);const n=f.actions.length;f.poll();assert.equal(f.actions.length,n);
 f.mode('menu');f.button(9,1);f.poll();f.poll();assert.equal(f.actions.length,n);
 for(const k of [6,8,9])f.button(k,0);f.poll();f.button(9,1);f.poll();assert.equal(f.actions.at(-1)[0],'pause');
});
test('focus loss and controller API refusal clear active pad input; disconnect cannot release a still-held keyboard grip',()=>{
 const f=fixture();f.poll();f.button(7,1);f.poll();f.action('keyboard',true);
 f.view.navigator.getGamepads=()=>{throw new DOMException('Unavailable','SecurityError');};f.poll();
 assert.equal(f.controller.readback().connected,false);assert.equal(f.state.keys.Space,true);
 f.action('keyboard',false);assert.equal(f.state.keys.Space,false);
 f.controller.dispose();
});

test('short keyboard-first grip with RT releases at the final lift, in either lift order',()=>{
  for(const gamepadFirstUp of [true,false]){
    const f=fixture();f.poll();f.action('keyboard',true);f.button(7,1);f.poll();
    if(gamepadFirstUp){f.button(7,0);f.poll();f.action('keyboard',false);}
    else{f.action('keyboard',false);f.button(7,0);f.poll();}
    assert.equal(f.state.keys.Space,false);
    assert.notEqual(f.state.space.grasp,'kept');
    assert.equal(f.state.events.filter(e=>e.type==='grasp').at(-1).down,false);
  }
  const f=fixture();f.poll();f.action('keyboard',true);f.action('keyboard',false);
  assert.equal(f.state.space.grasp,'kept');
});
