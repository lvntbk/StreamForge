# StreamForge v0.2 — Başlatma ve teknik demo

v0.1 ile ayrı çalışır. Compose proje ismi `streamforge-v02`, portu `8010`, veritabanı ve medya volume'ları ayrıdır. Eski sürümün işleri otomatik taşınmaz; eski klasör ve volume'ları silme.

## Ubuntu / Windows WSL

Docker Desktop'ı aç ve WSL entegrasyonunun çalıştığından emin ol. Proje klasöründe:

```bash
(umask 077; test -e .env || printf "STREAMFORGE_DB_PASSWORD=%s\n" "$(openssl rand -hex 24)" > .env)
docker compose up --build -d
docker compose ps
```

Mevcut v0.2 veritabanı volume’u kullanılıyorsa, .env dosyasına mevcut veritabanı parolasını gir; yeni rastgele parola mevcut PostgreSQL rolünün parolasını değiştirmez.

Tarayıcı: **http://localhost:8010**

```bash
curl http://localhost:8010/api/health
curl http://localhost:8010/api/system
```

Beklenen: `database: postgresql`, `worker_online: true`. İlk build internet bağlantısı gerektirir. Docker image'ları bir kere indikten sonra demo medya dosyası dış kaynağa ihtiyaç duymaz.

## 3 dakikalık görüşme demosu

1. Panelde Ingest → Job queue → Transcode → Delivery akışını göster. Veritabanı ve worker durumunu açıkla.
2. **Örnek video üret** ile özgün 12 saniyelik FFmpeg video oluştur. İş önce kuyruğa girer, sonra işlenir, en sonunda hazır olur.
3. **Oynat** seç. Otomatik kalite açıkken HLS master manifestini, ardından 360p ve 720p seçeneklerini göster. Gerçek çözünürlük değişimini kontrol et.
4. Video altındaki segment sayısı, boyutu ve tablodaki gerçek işlem süresini göster.
5. Swagger/OpenAPI: http://localhost:8010/docs. `/api/jobs`, `/api/system` ve `/api/jobs/{id}/media-info` üzerinden panelin gerçek API verisi kullandığını anlat.
6. İstersen hatalı MP4 yükleyerek `failed` ve yeniden deneme akışını göster. Hatalı dosyanın retry ile kendiliğinden düzgün hale gelmeyeceğini belirt.

### Veritabanı ve servis kontrolü

```bash
docker compose logs --tail=80 api worker
docker compose exec db psql -U streamforge -d streamforge -c 'SELECT id,title,status,attempts,encode_seconds FROM jobs ORDER BY created_at DESC;'
```

Bir iş hazır olduktan sonra `docker compose restart api worker` yap, paneli yenile ve videoyu yeniden oynat. Dosyaların ve iş kayıtlarının korunduğunu gör.

### Durdurmak

```bash
docker compose stop
```

Bu komut volume'ları silmez. **`docker compose down -v` kullanma**: yalnızca bilinçli veri sıfırlamaları için.

## Görüşmede doğru konumlandırma

Bu, çalışır yerel **VOD medya işleme prototipi**, henüz üretim ortamında çalışan OTT platformu değil. HLS ile otomatik kalite seçme özelliği mevcut, ağ kısıtlaması altında otomatik kalite geçiş performansı henüz ölçülmedi. Tek worker kullanılır. Canlı yayın, CDN, nesne depolama, dağıtık lease/fencing ve kullanıcı yetkilendirme kapsam dışı. PostgreSQL satır kilidiyle atomik iş sahiplenme, kalıcı metadata, hata yönetimi ve gerçek HLS dağıtımı bu sürümün ana kazanımlarıdır.

