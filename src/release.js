// The UI release changes independently of the saved workbook envelope.
// Keep the existing writer version for files from the unchanged codec.
(function(root){
  const release={number:'176.2',label:'Local r176.2',exportNumber:'175.6'};
  root.WIURelease=release;
  if(typeof module==='object')module.exports=release;
})(globalThis);
