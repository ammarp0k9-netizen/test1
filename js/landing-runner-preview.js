import {mountRunnerClip} from './runner-preview-clip.mjs';
const host=document.querySelector('[data-landing-runner]');
if(host){
  const toggle=host.querySelector('[data-runner-preview-pause]');
  mountRunnerClip(host.querySelector('video'),toggle);
  toggle.hidden=false;
}
