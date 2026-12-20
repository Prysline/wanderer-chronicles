'use strict';
// Historical v5 assertions deliberately run the same current source with ONLY the
// release startup switch disabled. Never use this fixture for the selected v6 checks.
const fs=require('node:fs'),path=require('node:path');
const live=path.resolve(__dirname,'../index.html'),read=fs.readFileSync;
fs.readFileSync=function(file,...args){
 const result=read.call(this,file,...args);
 if(typeof file!=='string'||path.resolve(file)!==live)return result;
 const text=Buffer.isBuffer(result)?result.toString('utf8'):result;
 if(typeof text!=='string'||text.split('const RELEASE_VERSION=6;').length!==2)throw Error('legacy fixture startup anchor');
 // Without a page there is no dialog to click: the test's own confirm and alert answer.
 const end=text.lastIndexOf('</script>'),answers='\naskConfirm=m=>confirm(m);showNotice=m=>alert(m);\n';
 const legacy=(text.slice(0,end)+answers+text.slice(end)).replace('const RELEASE_VERSION=6;','const RELEASE_VERSION=5;');
 return Buffer.isBuffer(result)?Buffer.from(legacy,'utf8'):legacy;
};
