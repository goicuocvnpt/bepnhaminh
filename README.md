# 🍜 Meal Planning App - Vietnamese Family Meal Planner

App lên thực đơn thông minh cho gia đình Việt Nam, tối ưu chi phí với Google Cloud Free Tier.

## 🚀 Quick Start Guide

### Prerequisites
- Node.js 18+
- Docker Desktop
- Google Cloud account với $300 free credit
- GitHub account

### 📋 Setup Checklist

#### 1️⃣ Clone và Setup Repository

```bash
# Clone repo
git clone https://github.com/YOUR_USERNAME/meal-planning-app.git
cd meal-planning-app

# Create branch structure
git checkout -b develop
git checkout -b feature/initial-setup
```

#### 2️⃣ Setup Google Cloud

```bash
# Install gcloud CLI
# macOS
brew install google-cloud-sdk

# Ubuntu/Debian
echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" | sudo tee -a /etc/apt/sources.list.d/google-cloud-sdk.list
curl https://packages.cloud.google.com/apt/doc/apt-key.gpg | sudo apt-key --keyring /usr/share/keyrings/cloud.google.gpg add -
sudo apt-get update && sudo apt-get install google-cloud-cli

# Windows - Download installer từ https://cloud.google.com/sdk/docs/install

# Login và tạo project
gcloud auth login
gcloud projects create meal-planner-$(date +%s) --name="Meal Planner"
gcloud config set project YOUR_PROJECT_ID

# Enable billing (cần để dùng $300 credit)
# Vào https://console.cloud.google.com/billing để link billing account
```

#### 3️⃣ Tạo Service Account và Download Key

```bash
# Tạo service account
gcloud iam service-accounts create github-actions \
  --display-name="GitHub Actions"

# Grant permissions
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:github-actions@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/run.admin"

gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:github-actions@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/storage.admin"

gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:github-actions@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/firestore.admin"

# Download key
gcloud iam service-accounts keys create ~/key.json \
  --iam-account=github-actions@YOUR_PROJECT_ID.iam.gserviceaccount.com
```

#### 4️⃣ Setup GitHub Secrets

1. Vào GitHub repo > Settings > Secrets and variables > Actions
2. Add new repository secret:
   - Name: `GCP_SA_KEY`
   - Value: Copy nội dung file `~/key.json`

#### 5️⃣ Setup Backend

```bash
cd backend

# Install dependencies
npm install

# Setup environment
cp .env.example .env

# Edit .env file
nano .env
```

**.env configuration:**
```env
NODE_ENV=development
PORT=8080
JWT_SECRET=your-super-secret-jwt-key-change-this
GCP_PROJECT_ID=your-project-id
FIRESTORE_EMULATOR_HOST=localhost:8081
```

#### 6️⃣ Run Local Development

```bash
# Terminal 1: Run Firestore emulator
npm install -g firebase-tools
firebase init emulators
firebase emulators:start

# Terminal 2: Run backend
cd backend
npm run dev

# Terminal 3: Run frontend (React Native với Expo)
cd frontend
npx create-expo-app . --template blank
npm install
npx expo start
```

#### 7️⃣ Deploy to Production

```bash
# Sử dụng script đã tạo
chmod +x deploy.sh
./deploy.sh

# Hoặc deploy manual
cd backend
gcloud run deploy meal-planner-api \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

## 💰 Free Tier Optimization Guide

### Kiểm soát chi phí GCP

| Service | Free Tier | Cách tối ưu |
|---------|-----------|-------------|
| Cloud Run | 2M requests/tháng | - Cache aggressive<br>- Batch requests<br>- Use CDN |
| Firestore | 1GB, 50K reads/ngày | - Cache với Redis<br>- Pagination<br>- Indexes |
| Cloud Storage | 5GB | - Compress images<br>- Lazy loading<br>- Delete old files |
| Cloud Build | 120 phút/ngày | - Build local<br>- Push Docker images |

### Monitoring Usage

```bash
# Check current billing
gcloud billing accounts list
gcloud alpha billing accounts get-iam-policy BILLING_ACCOUNT_ID

# Set budget alerts
gcloud billing budgets create \
  --billing-account=BILLING_ACCOUNT_ID \
  --display-name="Monthly Budget" \
  --budget-amount=50 \
  --threshold-rule=percent=50,basis=current-spend \
  --threshold-rule=percent=90,basis=current-spend
```

## 🏗️ Architecture

```mermaid
graph TB
    subgraph "Frontend"
        A[React Native App] --> B[API Gateway]
        W[Web App] --> B
    end
    
    subgraph "Google Cloud Platform"
        B --> C[Cloud Run]
        C --> D[Firestore]
        C --> E[Cloud Storage]
        C --> F[Redis Memorystore]
        
        G[Cloud Build] --> C
        H[GitHub Actions] --> G
    end
    
    subgraph "External Services"
        C --> I[Firebase Auth]
        C --> J[SendGrid Email]
    end
```

## 📱 Features Roadmap

### Phase 1 - MVP (Tháng 1-2)
- [x] User authentication
- [x] Recipe CRUD
- [x] Basic meal planning
- [x] Shopping list generation
- [ ] Vietnamese recipe database (100+ món)

### Phase 2 - Growth (Tháng 3-4)  
- [ ] AI-powered meal suggestions
- [ ] Nutrition tracking
- [ ] Family member profiles
- [ ] Budget optimization
- [ ] Grocery store integration

### Phase 3 - Monetization (Tháng 5-6)
- [ ] Premium features
- [ ] Meal kit delivery
- [ ] Sponsored recipes
- [ ] Export to PDF/Excel
- [ ] Community features

## 🔧 Development Commands

```bash
# Backend
cd backend
npm run dev          # Start dev server
npm test            # Run tests
npm run lint        # Check code quality
npm run build       # Build for production

# Frontend
cd frontend  
npm start           # Start Expo
npm run android     # Run on Android
npm run ios         # Run on iOS
npm run web         # Run on web
npm run build       # Build for production

# Database
firebase emulators:start    # Start local Firestore
npm run seed               # Seed database
npm run migrate           # Run migrations

# Deployment
./deploy.sh               # Deploy all services
gcloud run services list  # List deployed services
gcloud run logs read      # View logs
```

## 🐛 Debugging

### Common Issues

1. **Firestore permission denied**
```bash
# Update security rules
firebase deploy --only firestore:rules
```

2. **Cloud Run deployment fails**
```bash
# Check logs
gcloud run services logs read meal-planner-api

# Check quotas
gcloud compute project-info describe --project=YOUR_PROJECT_ID
```

3. **Build exceeds free tier**
```bash
# Build locally and push
docker build -t gcr.io/PROJECT_ID/SERVICE_NAME .
docker push gcr.io/PROJECT_ID/SERVICE_NAME
```

## 📚 Resources

- [Google Cloud Free Tier](https://cloud.google.com/free)
- [Cloud Run Documentation](https://cloud.google.com/run/docs)
- [Firestore Best Practices](https://firebase.google.com/docs/firestore/best-practices)
- [React Native Docs](https://reactnative.dev/)
- [GitHub Actions for GCP](https://github.com/google-github-actions)

## 🤝 Contributing

1. Fork the repo
2. Create feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit changes (`git commit -m 'Add AmazingFeature'`)
4. Push to branch (`git push origin feature/AmazingFeature`)
5. Open Pull Request

## 📄 License

MIT License - see [LICENSE](LICENSE) file

## 💡 Tips để không vượt Free Tier

### 1. Firestore Optimization
```javascript
// Use compound queries instead of multiple reads
const meals = await db.collection('meals')
  .where('userId', '==', userId)
  .where('date', '>=', startDate)
  .where('date', '<=', endDate)
  .get();

// Cache frequently accessed data
const cache = new Map();
function getCachedRecipe(id) {
  if (!cache.has(id)) {
    cache.set(id, fetchRecipe(id));
  }
  return cache.get(id);
}
```

### 2. Cloud Run Optimization
```javascript
// Enable response compression
app.use(compression());

// Implement request batching
app.post('/api/batch', async (req, res) => {
  const results = await Promise.all(
    req.body.requests.map(r => processRequest(r))
  );
  res.json(results);
});
```

### 3. Storage Optimization
```javascript
// Resize images before upload
const sharp = require('sharp');
async function optimizeImage(buffer) {
  return sharp(buffer)
    .resize(800, 800, { fit: 'inside' })
    .jpeg({ quality: 80 })
    .toBuffer();
}
```

## 📞 Support

- Email: support@mealplanner.app
- GitHub Issues: [Create issue](https://github.com/YOUR_USERNAME/meal-planning-app/issues)
- Documentation: [Wiki](https://github.com/YOUR_USERNAME/meal-planning-app/wiki)

---

**Made with ❤️ for Vietnamese families**
