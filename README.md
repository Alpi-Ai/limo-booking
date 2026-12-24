# Toronto Rio Limo

Toronto Rio Limo, Kanada'nın Toronto bölgesinde limuzin ve özel araç rezervasyonu yapılmasını sağlayan web tabanlı bir rezervasyon ve filo yönetim sistemidir.

Uygulama; müşteri rezervasyonları, araç yönetimi, sürücü atamaları, fiyatlandırma ve online ödeme işlemlerini tek bir sistem üzerinden yönetir.

## Kullanılan Teknolojiler

- Next.js 16
- React
- TypeScript
- Tailwind CSS
- Node.js
- PostgreSQL
- Prisma ORM
- Stripe
- Google Places API
- Google Routes API
- NextAuth

## Proje Özellikleri

### Müşteri Paneli
- Müşteri hesabı oluşturma ve giriş yapma
- Araç ve rezervasyon işlemleri
- Geçmiş ve yaklaşan rezervasyonları görüntüleme
- Profil bilgilerini güncelleme

### Rezervasyon Sistemi
- Alış ve varış noktası seçimi
- Google Maps üzerinden adres arama
- Mesafeye göre fiyat hesaplama
- Araç seçimi
- Ek hizmet seçimi
- Online ödeme

### Admin Paneli
- Rezervasyonları yönetme
- Araç ekleme ve düzenleme
- Sürücü yönetimi
- Müşteri yönetimi
- Fiyatlandırma ve ek hizmet yönetimi
- Ödeme ve operasyon takibi

### Sürücü Paneli
- Atanan yolculukları görüntüleme
- Yolculuk durumunu güncelleme
- Sürücü profilini görüntüleme

## Proje Klasör Yapısı

```text
app/
  admin/
  api/
  booking/
  customer/
  driver/
  fleet/
  login/
  register/

components/
lib/
prisma/
public/
scripts/
types/