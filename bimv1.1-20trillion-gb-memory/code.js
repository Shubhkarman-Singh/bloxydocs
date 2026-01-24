//bim, made by Ocelote, licensable under AGPL 3.0
//"bim" stands for "big index memory"
//20 zetabytes of memory!
//You get 5 quintillion slots of data!
//Use strings for big indices (bigger than 9 quadrillion)
//two easy functions: bim.set(index,value,callback) and bim.get(index,callback)
//uses bloxd's practically only storage option: block data

//probably don't modify this part unless your main world area occupies that space or if players can get there. Also DO NOT MODIFY once the code has gone into prodcution
const BASE = [-3.5e5,-3.5e5,-3.5e5]
const MAX_X = 700000
const MAX_Y = 300000
const MAX_Z = 700000
//probably don't modify this part unless Sticks become stackable again or the Slot count gets bumped (probably not happening anytime soon)
const ITEM = "Stick"
const SLOTS = 36
//modify this if description limit gets bumped (which might happen soon)
const MAX_DESC = 2000-24 //-24 because 2000 is the limit of the whole JSON not just the text
//modify this if rate limit gets bumped
const MAX_OPS = 3
const MAX_CHARS_PER_MIN = 40000 //limit decided by game devs
const LIMIT_WAIT = 30 //in ticks, time to wait when rate limit is hit
//modify this if ticks per second gets change
const TICKS_PER_SECOND = 20
//modify this if max object/array size gets increased
const MAX_CHEST_CACHE_SIZE = 200; //caches the contents of entire chests
const MAX_RAM_CACHE_SIZE = 2000; //caches individual slot values (the 'main' cache)
//do not edit anything below this (unless you know what you are doing)
class LRUCache {
constructor(maxSize) {
this.maxSize = maxSize;
this.cache = new Map();
}
get(key) {
if (!this.cache.has(key)) {
return undefined;
}
const value = this.cache.get(key);
this.cache.delete(key);
this.cache.set(key, value);
return value;
}
set(key, value) {
if (this.cache.has(key)) {
this.cache.delete(key);
} else if (this.cache.size >= this.maxSize) {
const leastRecentlyUsedKey = this.cache.keys().next().value;
this.cache.delete(leastRecentlyUsedKey);
}
this.cache.set(key, value);
}
}
const MAX_CHARS_PER_TICK = MAX_CHARS_PER_MIN/(TICKS_PER_SECOND*60)
// task format: [boolTrueEqualsWriteFalseEqualsRead,indexString,callback,(value)]
RAMtasksQueue = {start:0,end:0}
RAMcache = new LRUCache(MAX_RAM_CACHE_SIZE);
chestCache = new LRUCache(MAX_CHEST_CACHE_SIZE);
setSlot = function(pos,slot,item,amt,pid,att){
api.setStandardChestItemSlot(pos,slot,item,amt,pid,att)
let posStr = pos+''
let chestContents = chestCache.get(posStr);
if(!chestContents){
chestContents = api.getStandardChestItemSlots(pos)
}
chestContents[slot] = {name:item,amount:amt,attributes:att};
chestCache.set(posStr, chestContents);
}
getSlot = function(pos,slot){
let posStr = pos+''
let chestContents = chestCache.get(posStr);
if(!chestContents){
chestContents = api.getStandardChestItems(pos)
chestCache.set(posStr, chestContents);
}
return chestContents[slot]
}
RAMwait = 0
tick=()=>{
if(RAMwait>MAX_CHARS_PER_TICK)return RAMwait-=MAX_CHARS_PER_TICK
RAMwait=0
let trueMax = MAX_OPS*api.getNumPlayers()
mainLoop: for(let i = 0; i < trueMax; i++){
if(RAMtasksQueue.start===RAMtasksQueue.end){
RAMtasksQueue.start = 0
RAMtasksQueue.end = 0
break
}
let task = RAMtasksQueue[RAMtasksQueue.start]
let idxStr = task[1]
let decoded = decodeIndex(idxStr)
let pos = decoded.pos
let slot = decoded.slot
if(!api.isBlockInLoadedChunk(...pos)){
api.getBlock(pos)
break
}
let write = task[0]
let callback = task[2]
let value = ((task[3]??'')+'').slice(0,MAX_DESC)
if(write){
if(api.getBlock(pos)!=="Loot Chest")api.setBlock(pos,"Loot Chest"),RAMwait+=210
if(value===''){
setSlot(pos,slot,"Air")
if(getSlot(pos)===SLOTS){
api.setBlock(pos,"Air")
}
} else {
try{
let item = getSlot(pos,slot)
if((item?.name!==ITEM)||(item?.attributes?.customDescription!==value))
setSlot(pos,slot,ITEM,1,undefined,{customDescription:value})
let cachedValue = RAMcache.get(idxStr) || {val:"",max:0};
RAMwait+=Math.max(0,value.length+68+ITEM.length-cachedValue.max)
RAMcache.set(idxStr, {val:value,max:Math.max(value.length+68+ITEM.length,cachedValue.max)});
if(callback)callback(idxStr,value)
}catch(e){
api.log(e.name+': '+e.message)
if(e.name==="InternalError"||e.name==="ApiError"){
RAMwait = LIMIT_WAIT*MAX_CHARS_PER_TICK
break mainLoop
}
}
}
} else {
try{
let readVal = ""
let cachedValue = RAMcache.get(idxStr);
if(!cachedValue){
if(api.getBlock(pos)==="Loot Chest"){
let item = getSlot(pos,slot)
if(item?.name===ITEM){
readVal = item?.attributes?.customDescription
}
}
RAMcache.set(idxStr, {val:readVal,max:readVal.length+68+ITEM.length});
} else {
readVal=cachedValue.val
}
if(callback)callback(idxStr,readVal)
}catch(e){
api.log(e.name+': '+e.message)
if(e.name==="InternalError"||e.name==="ApiError"){
RAMwait = LIMIT_WAIT*MAX_CHARS_PER_TICK
break mainLoop
}
}
}
delete RAMtasksQueue[RAMtasksQueue.start]
RAMtasksQueue.start++
if(RAMwait>MAX_CHARS_PER_TICK)break mainLoop
}
}
function safeMod(numStr, divisor) {
let remainder = 0;
for (let i = 0; i < numStr.length; i++) {
remainder = (remainder * 10 + parseInt(numStr[i], 10)) % divisor;
}
return remainder;
}
function safeDivide(numStr, divisor) {
let quotient = '';
let remainder = 0;
for (let i = 0; i < numStr.length; i++) {
let currentDigit = parseInt(numStr[i], 10);
let currentNumber = remainder * 10 + currentDigit;
quotient += Math.floor(currentNumber / divisor);
remainder = currentNumber % divisor;
}
return quotient.replace(/^0+/, '');
}
let decodeIndex = function(idxStr) {
let tempIdxStr = String(idxStr)
let slot = safeMod(tempIdxStr, SLOTS)
tempIdxStr = safeDivide(tempIdxStr, SLOTS)
let x = safeMod(tempIdxStr, MAX_X)
tempIdxStr = safeDivide(tempIdxStr, MAX_X)
let y = safeMod(tempIdxStr, MAX_Y)
tempIdxStr = safeDivide(tempIdxStr, MAX_Y)
let z = safeMod(tempIdxStr, MAX_Z)
return {slot:slot, pos:[BASE[0]+x,BASE[1]+y,BASE[2]+z]}
}
bim = {
get:(index,callback)=>{
RAMtasksQueue[RAMtasksQueue.end]=[false,index+'',callback]
RAMtasksQueue.end++
},
set:(index,value,callback)=>{
RAMtasksQueue[RAMtasksQueue.end]=[true,index+'',callback,value]
RAMtasksQueue.end++
}
}