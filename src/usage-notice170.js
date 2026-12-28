/* Application chrome only. This text never enters a diagram or a workbook. */
(function(root){
  'use strict';
  const notice=Object.freeze({
  "shortZH": "未經書面許可，不得複製、改名、重新散布或部署本專案。",
  "shortEN": "No copying, rebranding, redistribution, or deployment without written permission.",
  "fullZH": "WrapItfUp 可供使用者建立並匯出自己的架構圖與 RTL。未經書面同意，不得複製、重新包裝、重新命名、散布，或將本專案或高度相似版本部署成公司內部／商業工具。使用者畫的圖與匯出的檔案屬於使用者。",
  "fullEN": "You may use WrapItfUp to create and export your own architecture diagrams and RTL. Without written permission, you may not copy, repackage, rename or distribute this project, or deploy this project or a substantially similar version as an internal corporate or commercial tool. You own the diagrams you create and the files you export.",
  "fingerprint": "WIU-XINYU0416-ARCHITECTURE-EDITOR-2026"
});
  root.WIUUsageNotice=notice;
  if(typeof module==='object')module.exports=notice;
})(globalThis);
