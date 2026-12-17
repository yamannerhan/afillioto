# AFİLLİOTO – Kurulum Rehberi

Bu rehber siteyi **GitHub Pages** üzerinde ücretsiz olarak yayınlamanızı, **afillioto.online** alan adını (GoDaddy) bağlamanızı ve **Google Search Console** kaydını yapmanızı adım adım anlatır.

---

## Dosyalar ne işe yarar?

| Dosya / klasör | Görevi |
|---|---|
| `index.html` | Ana sayfa (hizmetler, kampanya, popüler ürünler, randevu, SSS) |
| `magaza.html` | Mağaza (kategori, arama, sepet, WhatsApp ile sipariş) |
| `afl-yonetim.html` | **Gizli yönetim paneli** (sitede link yok, Google'a kapalı) |
| `data/site.json` | Sitenin bütün içeriği. Panel bu dosyayı düzenler |
| `assets/` | Tasarım, kodlar, görseller |
| `CNAME` | Alan adınız (`afillioto.online`) |
| `sitemap.xml`, `robots.txt` | Google için site haritası |

---

## 1) GitHub'a yükleme (yaklaşık 5 dakika)

1. <https://github.com> adresinde hesap açın veya giriş yapın.
2. Sağ üstteki **+** → **New repository**.
   - Repository name: `afillioto`
   - **Public** seçili olsun (ücretsiz GitHub Pages için gerekli)
   - **Create repository**
3. Açılan sayfada **uploading an existing file** bağlantısına tıklayın.
4. Zip'i bilgisayarınızda açın. **İçindeki tüm dosya ve klasörleri** (klasörün kendisini değil) sürükleyip bırakın.
   - `.nojekyll` gizli dosyası görünmüyorsa sorun değil.
5. En altta **Commit changes**.

## 2) GitHub Pages'i açma

1. Depoda **Settings** → soldan **Pages**.
2. **Source:** `Deploy from a branch` → **Branch:** `main` / `/ (root)` → **Save**.
3. **Custom domain** kutusuna `afillioto.online` yazın → **Save**.
4. DNS ayarları (aşağıda) etki edince **Enforce HTTPS** kutusunu işaretleyin. Kutu 15 dakika ile 24 saat arasında aktif olur.

## 3) GoDaddy DNS ayarları

GoDaddy → **Alan Adlarım** → `afillioto.online` → **DNS** → **DNS Kayıtları**

1. Varsa **@** adına ait eski **A** kaydını (ör. "Parked") **silin**.
2. Aşağıdaki **4 adet A kaydını** ekleyin (Ad: `@`, TTL: varsayılan):

| Tür | Ad | Değer |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |

3. **www** için **CNAME** kaydı (varsa mevcut `www` kaydını düzenleyin):

| Tür | Ad | Değer |
|---|---|---|
| CNAME | www | `KULLANICIADINIZ.github.io` |

> `KULLANICIADINIZ` yerine kendi GitHub kullanıcı adınızı yazın.
> DNS'in yayılması birkaç dakika ile 24 saat arasında sürebilir.

## 4) Yönetim paneli

Adres: **https://afillioto.online/afl-yonetim.html**
(Bu adresi kimseyle paylaşmayın. Sitede hiçbir yerde linki yoktur.)

- Adres: **afillioto.online/admin**
- Şifre: **`yamann01`** → panelde **Şifre Değiştir & Yedek** bölümünden istediğiniz zaman değiştirebilirsiniz.

### Panelin GitHub'a kayıt yapabilmesi için anahtar (token)

1. GitHub → sağ üstte profil resmi → **Settings** → en altta **Developer settings**
2. **Personal access tokens** → **Fine-grained tokens** → **Generate new token**
3. Ayarlar:
   - Token name: `afillioto-panel`
   - Expiration: 1 yıl (süresi dolunca yenisini oluşturursunuz)
   - Repository access: **Only select repositories** → `afillioto`
   - Permissions → Repository permissions → **Contents: Read and write**
4. **Generate token** → çıkan `github_pat_...` anahtarını kopyalayın.
5. Panelde **GitHub Bağlantısı** bölümüne kullanıcı adınızı, `afillioto` depo adını ve anahtarı girip **Kaydet & test et**.

> Anahtar yalnızca o cihazın tarayıcısında saklanır. Telefon ve bilgisayardan ayrı ayrı girmeniz gerekir. Anahtarı kimseyle paylaşmayın.

### Panelde neler yapılır?

- **WhatsApp numarası:** `905XXXXXXXXX` biçiminde girin. Tüm WhatsApp butonları, randevu formu ve sepet siparişi bu numaraya gider.
- Hero başlığı, açıklamalar, duyuru şeridi, çalışma saatleri, adres, Google Harita, sosyal medya
- **Kampanya geri sayımı:** başlık, rozet, bitiş tarihi. Süre bitince kampanya kendiliğinden gizlenir.
- **Hizmetler:** ekleme, silme, sıralama, fiyat ve süre
- **Ürünler:** fotoğraf yükleme, kategori, stok, fiyat, eski fiyat (otomatik % indirim rozeti), popüler işareti, ürüne özel fırsat geri sayımı
- **Kategoriler, öne çıkan özellikler, çalışma adımları, SSS**
- Yedek indirme ve geri yükleme

Değişiklikler önce o cihazda taslak olarak saklanır. **Önizle** ile kontrol edin, sonra **Yayınla**'ya basın. Site 1-2 dakika içinde güncellenir.

## 5) Google Search Console ve site haritası

1. <https://search.google.com/search-console> → **Mülk ekle** → **Alan adı** → `afillioto.online`
2. Google'ın verdiği **TXT** kaydını kopyalayın.
3. GoDaddy DNS → **Yeni kayıt ekle** → Tür: **TXT**, Ad: `@`, Değer: kopyaladığınız kod → Kaydet
4. Search Console'da **Doğrula**. Gerekirse birkaç saat sonra tekrar deneyin.
5. Soldan **Site haritaları** → `sitemap.xml` yazın → **Gönder**
6. **URL denetimi** → `https://afillioto.online/` → **Dizine eklenmesini iste**

## 6) Google İşletme Profili (önerilir)

Yerel aramalarda ve Haritalar'da görünmek için <https://business.google.com> üzerinden işletmenizi ekleyin, web sitesi olarak `https://afillioto.online` yazın.

---

### Sık karşılaşılan sorunlar

- **Site açılmıyor / "Site not found":** DNS henüz yayılmamış olabilir. Ayrıca Pages ayarında Custom domain alanının dolu olduğunu kontrol edin.
- **Panelde "Token bu depoya yazma iznine sahip değil":** Token'da depo seçili mi ve **Contents: Read and write** izni verilmiş mi, kontrol edin.
- **Yayınladım ama sitede eskisi görünüyor:** 1-2 dakika bekleyip sayfayı yenileyin. Telefonda gerekirse sekmeyi kapatıp yeniden açın.
- **Şifreyi unuttum:** GitHub'da `data/site.json` dosyasını açın → kalem simgesi → `adminHash` satırının değerini şununla değiştirin: `a8d773b5865cc76b46226a63b78ee894f6c83bf1905684b1badb6a4f363a386c` → Commit. Şifre yeniden `yamann01` olur. Girişten sonra hemen değiştirin.
