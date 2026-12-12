(function(root){
  const edition=root.WIURelease?.label||'Public';
  root.WIUReleaseReview={html:'<p>WrapItfUp '+edition+' 使用通用範例，保留介面編輯、Top 接線、設計檢查與離線匯出。</p>'+
    '<p>公開版未附內部文件或公司工具。匯出時可分別確認 Top RTL、org、Empty 和 Linux 工作包。實際產生、編譯與模擬結果請以當次執行紀錄為準。</p>'};
})(globalThis);
