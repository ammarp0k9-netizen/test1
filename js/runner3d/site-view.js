import {createView,levels} from './scene.js';
export {fresh,step,STEP,action} from './course.js';
export {exampleRound,recoveryExamples} from './recovery-preview.js';
export {createCoinAudio,createQuestionSpeech} from './runner-audio.js';
export {worlds} from './worlds.js';

// Picker, collision demonstration and running round share a single WebGL context.
export function siteView(canvas,character,quality){
  const surface=canvas.parentElement, view=createView(canvas,character,Object.hasOwn(levels,quality)?quality:'stable');
  let current=null, idle=false;
  function redraw(){view.resize();if(current)view.render(current,0,idle,true);}
  const observer=new ResizeObserver(redraw);observer.observe(surface);
  return {
    present(parent,state,costume,angle=null){
      const moved=surface.parentElement!==parent;
      if(moved)parent.prepend(surface);
      view.setCharacter(costume);view.setPortrait(angle);
      current=state;idle=angle!==null;
      if(moved)view.resize();view.render(state,0,idle,true);
    },
    draw(state,delta=0,fraction=1){
      current=state;idle=false;view.render(state,delta,false,delta===0,fraction);
    },
    setQuality(level){view.setQuality(level);if(current)view.render(current,0,idle,true);},
    budget:view.budget,
    destroy(){observer.disconnect();view.dispose();}
  };
}
