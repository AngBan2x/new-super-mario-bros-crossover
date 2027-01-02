#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';
function option(name, fallback) { const i=process.argv.indexOf(name); return i>=0?process.argv[i+1]:fallback; }
const keys=option('--keys','X').split(',').map(k=>k.trim().toUpperCase()).filter(Boolean);
const holdMs=Number(option('--hold-ms','4000')), count=Number(option('--count','50')), interval=Number(option('--interval','120'));
const source=option('--source','Captura de ventana'), out=resolve(option('--out','test-results/flash-input-capture'));
const title=option('--window-title','Adobe Flash Player 32');
if(!keys.length||keys.some(k=>! /^(X|Z|LEFT|UP|RIGHT|DOWN|SPACE|ENTER|SHIFT|CTRL|ALT)$/.test(k))||!Number.isInteger(holdMs)||holdMs<1||holdMs>60000||!Number.isInteger(count)||count<1||!Number.isFinite(interval)||interval<0) throw new Error('Invalid keys or capture timing.');
const capture=spawn(process.execPath,[resolve('scripts/capture_obs_source.mjs'),'--source',source,'--out',out,'--count',String(count),'--interval',String(interval),'--width','1280','--height','720'],{stdio:'inherit',env:process.env});
const captureDone=new Promise((res,rej)=>{capture.once('error',rej);capture.once('exit',res);});
try {
 await delay(1000);
 const input=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',resolve('scripts/flash_send_keys.ps1'),'-Keys',keys.join(','),'-HoldMs',String(holdMs),'-WindowTitlePattern',title],{stdio:'inherit',env:process.env});
 const inputExit=await new Promise((res,rej)=>{input.once('error',rej);input.once('exit',res);});
 if(inputExit!==0) capture.kill();
 const captureExit=await captureDone;
 if(inputExit!==0||captureExit!==0) process.exitCode=1;
 else console.log('Flash input and OBS capture completed: keys='+keys.join(',')+' frames='+count+' dir='+out);
} catch(error) { capture.kill(); await captureDone.catch(()=>{}); throw error; }
