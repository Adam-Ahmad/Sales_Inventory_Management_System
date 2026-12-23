# ShopOS — نظام إدارة المبيعات والمخزون (Sales & Inventory Management System)

نظام متكامل لإدارة المبيعات ونقطة البيع (POS) والمخزون والمشتريات والمصروفات والتقارير المالية، مبني كـ **Full-Stack PWA** مع دعم كامل للغة **العربية (RTL)** والإنجليزية (**LTR**).

---

## التقنيات المستخدمة (Tech Stack)

| الطبقة | التقنية |
| --- | --- |
| **Frontend** | Vue.js 3 + Vite + Vue I18n (AR RTL / EN LTR) + Chart.js + Bootstrap Icons |
| **PWA** | `vite-plugin-pwa` (Workbox Service Worker, Offline Fallback, Web App Manifest, Icons) |
| **Backend** | Node.js + Express.js RESTful APIs (Layered Architecture) |
| **Database & ORM** | PostgreSQL + **Sequelize ORM** + **Sequelize CLI Migrations & Seeders** |
| **Deployment** | **Railway** (Single-service Backend + Built Vue Frontend + Managed PostgreSQL) |

---

## هيكل المشروع (Project Structure)

```text
├── client/                         # تطبيق Vue 3 + Vite + PWA + i18n (AR/EN)
│   ├── public/icons/               # أيقونات PWA (192x192, 512x512, maskable, SVG)
│   ├── src/
│   │   ├── components/             # Sidebar, Topbar, Toast, ConfirmModal, InvoiceModal, BaseChart
│   │   ├── composables/            # useStore, useTheme, useToast, useConfirm, usePwa
│   │   ├── i18n/                   # ملفات الترجمة الكاملة (ar.js / en.js) + تبديل RTL/LTR
│   │   ├── services/api.js         # عميل REST API مع JWT و AbortController Timeout
│   │   ├── styles/main.css         # نظام التصميم (CSS Logical Properties + Light/Dark Mode)
│   │   └── views/                  # Login, Dashboard, POS, Invoices, Inventory, Purchases, Records, Expenses, Users
│   └── vite.config.js              # إعداد Vite + PWA + Dev Proxy
├── src/
│   ├── config/                     # env.js, sequelize.config.js, db.js
│   ├── models/                     # نماذج Sequelize والعلاقات (11 جدول)
│   ├── database/
│   │   ├── migrations/             # ملفات التهجير (Sequelize Migrations)
│   │   └── seeders/                # البيانات الأولية (Sequelize Seeders)
│   ├── middleware/                 # JWT Auth/RBAC, Security/CSP, RateLimiter, RequestLogger, ErrorHandler
│   ├── services/                   # منطق الأعمال ومعاملات ACID مع LOCK.UPDATE
│   ├── routes/                     # وحدات REST API + /api/health
│   ├── app.js                      # مصنع Express (يخدم /api + client/dist)
│   └── server.js                   # نقطة التشغيل + Graceful Shutdown
├── railway.json                    # إعدادات البناء والنشر التلقائي على Railway
├── .sequelizerc                    # إعدادات مسارات Sequelize CLI
├── .env.example                    # نموذج متغيرات البيئة
└── ARCHITECTURE.md                 # وثيقة التصميم المعماري ومخطط ERD
```

---

## التشغيل محلياً (Local Setup)

### 1. تثبيت الاعتماديات
```bash
npm install
npm --prefix client install
```

### 2. إعداد متغيرات البيئة
انسخ `.env.example` إلى `.env` وعدّل رابط قاعدة البيانات ومفتاح `JWT_SECRET`:
```bash
cp .env.example .env
```

### 3. تشغيل الـ Migrations وإضافة البيانات الأولية
```bash
# إنشاء/تحديث الجداول عبر Sequelize Migrations
npm run migrate

# التحقق من حالة الـ Migrations
npm run migrate:status

# إضافة البيانات التجريبية (مدير، مشرف، كاشير، تصنيفات، موردين، منتجات)
npm run seed
```
> للتراجع عن آخر Migration محلياً: `npm run migrate:undo`

### 4. تشغيل المشروع (Development)
في نافذة الطرفية الأولى (Backend API):
```bash
npm run dev
```
في نافذة الطرفية الثانية (Vue 3 Vite Dev Server مع PWA/HMR):
```bash
npm run client:dev
```
ثم افتح `http://localhost:5173` (يتم توجيه طلبات `/api` تلقائياً إلى المنفذ `4000`).

### 5. تشغيل نسخة الإنتاج محلياً (Production Preview)
```bash
npm run client:build
npm run start:prod
```
ثم افتح `http://localhost:4000`.

### حسابات الدخول التجريبية
| الدور | البريد الإلكتروني | كلمة المرور |
| --- | --- | --- |
| مدير النظام (Admin) | `admin@shop.com` | `Admin123!` |
| مدير متجر (Manager) | `manager@shop.com` | `Manager123!` |
| كاشير (Cashier) | `cashier@shop.com` | `Cashier123!` |

---

## النشر على منصة Railway (Production Deployment)

تم تجهيز ملف `railway.json` ليعمل النشر تلقائياً بخدمة واحدة متكاملة (Backend + Built Vue PWA + Migrations):

1. ارفع المشروع إلى مستودع **GitHub** (تأكد أن `.env` و `node_modules` داخل `.gitignore`).
2. أنشئ مشروعاً جديداً على [Railway](https://railway.app) وأضف:
   - قاعدة بيانات **PostgreSQL** (`+ New → Database → Add PostgreSQL`).
   - خدمة التطبيق (`+ New → GitHub Repo → اختر المستودع`).
3. في تبويب **Variables** لخدمة التطبيق أضف المتغيرات التالية:
   ```env
   NODE_ENV=production
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   JWT_SECRET=<مفتاح-عشوائي-قوي-32-حرف-على-الأقل>
   JWT_EXPIRES_IN=12h
   BCRYPT_ROUNDS=12
   CORS_ORIGIN=*
   ```
   > ملاحظة: يتم تفعيل SSL تلقائياً لروابط PostgreSQL البعيدة في وضع `production` (ويمكن التحكم به يدوياً عبر `PGSSL=true` أو `PGSSL=false`).
4. عند كل عملية نشر (Deploy)، يقوم Railway تلقائياً بـ:
   - تثبيت الاعتماديات وبناء واجهة Vue PWA إلى `client/dist`.
   - تنفيذ `npm run migrate` لتطبيق جميع **Sequelize Migrations** بأمان.
   - تشغيل الخادم `npm start` وفحص الجاهزية عبر `GET /api/health`.
5. لإضافة البيانات الأولية لأول مرة على الإنتاج، شغّل من **Railway CLI**:
   ```bash
   railway run npm run seed
   ```

---

## مميزات النظام التقدمي (PWA) ودعم RTL/LTR
- قابل للتثبيت على **Android / iOS / Chrome / Edge / Desktop** مباشرة عبر زر **تثبيت التطبيق** أو قائمة المتصفح.
- Service Worker ذكي (استراتيجية `NetworkFirst` لـ API مع مهلة 5 ثوانٍ، و`CacheFirst` للخطوط والأصول الثابتة).
- شريط تنبيه تلقائي عند انقطاع الإنترنت.
- تبديل فوري بين **العربية (RTL بخط Cairo)** والإنجليزية **(LTR بخط Inter)** مع حفظ التفضيل، ووضع **Light / Dark Mode**.

للمزيد من التفاصيل المعمارية ومخطط قاعدة البيانات (ERD) راجع [ARCHITECTURE.md](./ARCHITECTURE.md).
