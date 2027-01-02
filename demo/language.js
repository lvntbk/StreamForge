// Translate interface text only. User files and numeric form values are untouched.
(()=>{
 const phrases=new Map(Object.entries({
 '5 saniye geri':'Back 5 seconds','5 saniye ileri':'Forward 5 seconds','Dönüştür':'Convert','Kesmek veya dönüştürmek için cihazından bir video seç.':'Choose a video from your device to trim or convert it.',
 'StreamForge · Video paneli':'StreamForge · Video dashboard',
 'Uygulamayı kur':'Install app','Tema değiştir':'Switch theme','Video seç':'Open video',
 'Ana ekrana ekle':'Add to home screen','Kapat':'Close',
 'Safari’de Paylaş → Ana Ekrana Ekle → Ekle. Görünüyorsa Web Uygulaması Olarak Aç seçeneğini etkinleştir.':'In Safari, select Share → Add to Home Screen → Add. Enable Open as Web App if shown.',
 'Chrome’da ⋮ → Ana ekrana ekle → Yükle. Bazı cihazlarda Uygulamayı yükle seçeneği görünür.':'In Chrome, select ⋮ → Add to Home screen → Install. Some devices show Install app.',
 'Çevrimdışı açılış için önce internete bağlıyken sayfayı aç. Galeri ve dışa aktarma internet gerektirir.':'Open the app online first. Gallery playback and export require internet access.',
 'HLS / OYNATMA PANELİ':'HLS / PLAYBACK','Dalga hareketi':'Wave motion','Gün batımı':'Sunset',
 'Yükleniyor':'Loading','Hazır':'Ready','Oynatılamadı':'Playback failed','Oynatılıyor':'Playing','Duraklatıldı':'Paused','Bitti':'Ended',
 'Bağlantı hatası':'Network error','Desteklenmiyor':'Unsupported','Açılamadı':'Invalid video',
 'YEREL VİDEO':'LOCAL VIDEO','Videoyu oynat':'Play video','Gün batımı animasyonu':'Sunset animation','Renkli dalga animasyonu':'Animated waves',
 'Videoda ilerle':'Seek','Oynat':'Play','Duraklat':'Pause','Oynatma hızı':'Playback speed','Kare al':'Save frame','Resim içinde resim':'Picture in picture','Tam ekran':'Full screen',
 'Klip aralığı':'Clip range','Başlangıç (sn)':'Start (s)','Bitiş (sn)':'End (s)','Başlangıcı ayarla':'Adjust start','Bitişi ayarla':'Adjust end',
 'Aralığı oynat':'Play selection','Tüm video':'Full video','Görüntü kalitesi':'Video quality','Kalite seçimi':'Quality selection','Otomatik':'Auto',
 'Ağ simülasyonu':'Network simulation','Gerçek bağlantı':'Actual connection','Çözünürlük':'Resolution','Video kodeği':'Video codec','Kare hızı':'Frame rate','Segment süresi':'Segment length','Video süresi':'Video duration',
 'Video stüdyosu':'Video studio','Süre':'Duration','Dosya boyutu':'File size','Çıktı biçimi':'Output format','MP4 · Video':'MP4 · Video',
 'GIF · En fazla 10 sn':'GIF · Up to 10 s','MP3 · Yalnızca ses':'MP3 · Audio only','Merkezden kırp':'Center crop','Orijinal oran':'Original ratio','Kare · 1:1':'Square · 1:1','Dikey · 9:16':'Portrait · 9:16','Yatay · 16:9':'Landscape · 16:9',
 'Döndür':'Rotate','90° sağa':'90° clockwise','90° sola':'90° counterclockwise','Çıkış çözünürlüğü':'Output resolution','Sıkıştırma':'Compression',
 'Klipleri birleştir · Yazı ve logo':'Merge clips · Text and logo','Montaj':'Montage',
 'Önizle':'Preview','Durdur':'Stop','Geri al':'Undo','Yinele':'Redo','+ Video ekle':'+ Add video',
 "Taslağa devam et":"Resume draft",
 "Montaj önizleme konumu":"Montage preview position",
 "Klip başlangıcı (sn)":"Clip start (s)",
 "Klip bitişi (sn)":"Clip end (s)",
 "Kesimi uygula":"Apply trim",
 "Kes":"Trim",
 "Yazının görünme aralığı":"Text visibility range",
 "Logonun görünme aralığı":"Logo visibility range",
 "Başlangıç (sn)":"Start (s)",
 "Bitiş (sn)":"End (s)",
 "Taslağı cihazda sakla":"Keep draft on this device",
 "Taslağı sil":"Delete draft",
 "Taslak bu cihazda kaydedildi. Değişiklikler otomatik kaydedilir.":"Draft saved on this device. Changes are saved automatically.",
 "Taslak açıldı. Değişiklikler bu cihazda otomatik kaydedilir.":"Draft opened. Changes are saved on this device automatically.",
 "Taslak kaydediliyor…":"Saving draft\u2026",
 "Taslak silindi.":"Draft deleted.",
 "Taslak kaydedilemedi. Tarayıcı depolamasını kontrol edip yeniden dene.":"Could not save the draft. Check browser storage and try again.",
 "Taslak açılamadı. Yeni bir montaj başlatabilirsin.":"Could not open the draft. You can start a new montage.",
 "Bu tarayıcıda taslak depolaması kullanılamıyor.":"Draft storage is unavailable in this browser.",
 "Taslak silinemedi.":"Could not delete the draft.",
 "Klip aralığını kontrol et. Montaj en fazla 2 dakika olabilir.":"Check the trim range. A montage can be at most 2 minutes.",
 "Başlangıç ve bitişi kontrol et. En fazla 120 saniye girebilirsin.":"Check the start and end. The maximum is 120 seconds.",
 "Her klibin kesimini ayrı ayarlayabilirsin. Bir montaj en fazla 5 klip, 100 MB ve 2 dakika olabilir. Kayıt sırasında ekranı açık tut.":"Trim each clip separately. A montage can contain up to 5 clips, 100 MB and 2 minutes. Keep the screen on while recording.",
 'Yazıyı kaldır':'Remove text','Logoyu değiştir':'Replace logo',
 'PNG, JPG veya WebP seç. En fazla 3 MB ve 8 megapiksel.':'Choose PNG, JPG or WebP. Up to 3 MB and 8 megapixels.',
 'Yazı':'Text','Alt':'Bottom','Orta':'Middle','Üst':'Top','Logoyu kaldır':'Remove logo',
 'Sağ üst':'Top right','Sol üst':'Top left','Sağ alt':'Bottom right',
 'Paylaş':'Share','MP4’e dönüştür':'Convert to MP4','MP4 indir':'Download MP4','WebM indir':'Download WebM',
 'MP4 dönüştürme motoru internet bağlantısı gerektirir.':'The MP4 conversion engine requires an internet connection.',
 'Paylaşım açılamadı. Videoyu indirebilirsin.':'Could not open sharing. You can download the video.',
 'MP4 dönüştürme iptal edildi.':'MP4 conversion canceled.',
 'Dönüştürmeyi iptal et':'Cancel conversion','MP4 hazırlanıyor…':'Preparing MP4…','MP4 hazır.':'MP4 ready.',
 'MP4 hazırlanamadı. WebM dosyasını indirebilirsin.':'Could not prepare MP4. You can download the WebM.',
 'MP4 dönüştürme zaman aşımına uğradı. WebM dosyasını indirebilirsin.':'MP4 conversion timed out. You can download the WebM.',
 'MP4 · Montajı kaydet':'MP4 · Record montage','WebM · Montajı kaydet':'WebM · Record montage',
 'İlk klibin seçili aralığı ve eklenen videoların tamamı kullanılır. En fazla 5 klip, 100 MB ve 2 dakika. Kayıt sırasında ekranı açık tut.':'Uses the selected range of the first clip and all of each added video. Up to 5 clips, 100 MB and 2 minutes. Keep the screen on while recording.',
 'Paylaşım ayarı':'Sharing preset','Özel':'Custom',
 'Hedef boyut':'Target size','Sınır yok':'No limit',
 'En fazla 10 MB':'Up to 10 MB','En fazla 25 MB':'Up to 25 MB','En fazla 50 MB':'Up to 50 MB',
 'Kalite, seçilen klip süresine göre otomatik ayarlanır.':'Quality adjusts automatically to the selected clip length.',
 'Boyut sınırı aşıldı. Klibi kısalt veya daha yüksek bir sınır seç.':'Size limit exceeded. Shorten the clip or choose a larger limit.',
 'Yüksek kalite':'High quality','Dengeli':'Balanced','Küçük dosya':'Small file','Sesi kaldır':'Remove audio',
 'İlk işlemde 31 MB indirilir. Düzenlemeler indirilen dosyaya uygulanır.':'First export downloads 31 MB. Edits apply to the exported file.',
 'Sıkıştır ve MP4 oluştur':'Compress and export MP4','MP3 oluştur':'Export MP3','GIF oluştur':'Export GIF','Orijinal':'Original','Çıktı':'Output',
 'Oynatma performansı':'Playback performance','Son 30 saniye':'Last 30 seconds','Segment hızı':'Segment speed','Video bit hızı':'Video bitrate','Tampon':'Buffer','Gösterilen kare':'Rendered frames','Video galerisi':'Video gallery',
 'Videonu seç veya sürükle':'Choose or drop a video','Dosya cihazında kalır.':'Your file stays on this device.',
 'Kısayollar':'Shortcuts','Oynatıcı':'Player','Stüdyo':'Studio','Analiz':'Stats','Galeri':'Gallery','İptal et':'Cancel','İptal edildi.':'Canceled.',
 'Ağ profilini değiştirerek otomatik kalitenin farklı hızlara nasıl uyum sağladığını izle.':'Switch network profiles to see how automatic quality adapts.',
 'Otomatik kalite gerçek bağlantı hızına göre ayarlanır.':'Quality adapts to the actual connection speed.',
 'Simülasyon yalnızca bu oynatıcıya segment teslimini yavaşlatır. Otomatik kalite etkin.':'Simulation limits segment delivery to this player only. Auto quality is enabled.',
 'Dosya cihazında kalır. Çözünürlük kaynaktan büyükse video büyütülmez.':'The file stays on your device. Smaller videos are never upscaled.',
 'Dönüştürme sınırı 100 MB, 2 dakika ve 8,3 megapiksel.':'Export limits are 100 MB, 2 minutes and 8.3 megapixels.',
 'GIF için en fazla 10 saniyelik aralık seç.':'Select up to 10 seconds for a GIF.',
 'Başlangıç ve bitiş sürelerini kontrol et.':'Check the start and end times.',
 'Bir video dosyası seç. MP4 veya WebM deneyebilirsin.':'Select a video file. Try MP4 or WebM.',
 'Bu video tarayıcıda açılamadı. MP4 veya WebM dene.':'Cannot open this video. Try MP4 or WebM.',
 'Dönüştürücü yükleniyor…':'Loading converter…','Dönüştürülüyor…':'Converting…','İşlem durumu':'Export progress',
 'Dönüştürücü yüklenemedi. Bağlantını kontrol et.':'Cannot load converter. Check your connection.',
 'Dönüştürücü başlatılamadı.':'Cannot start converter.',
 'Dönüştürme başarısız. Daha küçük bir video dene.':'Export failed. Try a smaller video.',
 'İşlem süresi doldu. Daha kısa bir video dene.':'Export timed out. Try a shorter video.',
 'Ses çıkarılamadı. Ses kanalı olan bir video seç.':'Audio extraction failed. Choose a video with audio.',
 'Video yüklenemedi. Sayfayı yenileyip tekrar dene.':'Video unavailable. Reload to retry.',
 'Bu tarayıcı HLS oynatmayı desteklemiyor.':'HLS playback is unavailable.',
 'Bu tarayıcının yerleşik oynatıcısında ağ simülasyonu kullanılamıyor.':'Network simulation is unavailable with native playback.',
 'Çevrimdışısın. Video seçerek cihazındaki bir dosyayı oynatabilirsin.':'You are offline. Open a local video to play it.',
 'Çevrimdışı açılış etkinleştirilemedi.':'Offline mode unavailable.',
 'Önce videoyu oynat.':'Play the video first.','Bu kare kaydedilemedi.':'Could not save this frame.',
 'Önce oynatmayı başlat veya tarayıcı izinlerini kontrol et.':'Start playback or check browser permissions.',
 'Tam ekran için oynatıcı kontrollerini kullan.':'Use the player controls for full screen.'
 }));
 function translate(text){
  return phrases.get(text)??text.replace('En fazla ','Up to ').replace(/\bsn$/,'s')
   .replace(' indir',' download').replace(/İşleniyor · %(\d+)/, 'Processing · $1%').replace(' hazır · ',' ready · ')
   .replace('Boyut aynı','Same size').replace(/%([\d,]+) daha (büyük|küçük)/,(_,n,w)=>n.replace(',','.')+'% '+(w==='büyük'?'larger':'smaller'));
 }
 let english=false;
 const original=new WeakMap();
 function render(node){
  if(!node.parentElement || node.parentElement.closest('script,style,#language,output'))return;
  if(node.parentElement.matches('h1')&&!document.querySelector('#local').hidden)return;
  if(!original.has(node))original.set(node,node.data);
  const value=original.get(node);
  const result=english?value.replace(value.trim(),translate(value.trim())):value;
  if(node.data!==result)node.data=result;
 }
 function visit(parent){
  const walker=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT);
  while(walker.nextNode())render(walker.currentNode);
 }
 const toggle=document.querySelector('#language');
 function apply(){
  document.documentElement.lang=english?'en':'tr';
  toggle.textContent=english?'TR':'EN';
  toggle.setAttribute('aria-label',english?'Türkçe':'English');
  visit(document.documentElement);
  for(const el of document.querySelectorAll('[aria-label]:not(#language):not(video)')){
   el.dataset.tr??=el.getAttribute('aria-label');
   el.setAttribute('aria-label',english?translate(el.dataset.tr):el.dataset.tr);
  }
 }
 try{english=localStorage.getItem('sf-lang')==='en'}catch{}
 apply();
 toggle.onclick=()=>{
  english=!english;
  apply();
  try{localStorage.setItem('sf-lang',document.documentElement.lang)}catch{}
 };
 new MutationObserver(records=>{
  if(english)for(const record of records)for(const node of record.addedNodes){
   if(node.nodeType===Node.TEXT_NODE)render(node);
  }
 }).observe(document.body,{childList:true,subtree:true});
})();
