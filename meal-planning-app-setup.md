# 🍜 Meal Planning App - Setup Guide

## 📂 Repository Structure

```
meal-planning-app/
├── backend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   ├── recipes/
│   │   │   ├── meal-plans/
│   │   │   └── shopping-lists/
│   │   ├── models/
│   │   ├── services/
│   │   ├── middleware/
│   │   └── config/
│   ├── package.json
│   ├── .env.example
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── screens/
│   │   ├── components/
│   │   ├── navigation/
│   │   ├── services/
│   │   └── utils/
│   ├── package.json
│   └── app.json
├── database/
│   ├── migrations/
│   └── seeds/
├── cloud/
│   ├── terraform/
│   └── k8s/
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
├── docker-compose.yml
└── README.md
```

## 🔧 Step 1: Setup Github Repository

```bash
# 1. Create new repo on Github
# Go to github.com/new and create "meal-planning-app"

# 2. Clone locally
git clone https://github.com/YOUR_USERNAME/meal-planning-app.git
cd meal-planning-app

# 3. Initialize project structure
mkdir -p backend frontend database cloud .github/workflows
```

## ☁️ Step 2: Setup Google Cloud

### 2.1 Enable Required APIs

```bash
# Install gcloud CLI first
# https://cloud.google.com/sdk/docs/install

# Login and setup project
gcloud auth login
gcloud projects create meal-planner-app-2024 --name="Meal Planner"
gcloud config set project meal-planner-app-2024

# Enable necessary APIs
gcloud services enable compute.googleapis.com
gcloud services enable container.googleapis.com
gcloud services enable cloudbuild.googleapis.com
gcloud services enable firestore.googleapis.com
gcloud services enable storage.googleapis.com
gcloud services enable run.googleapis.com
```

### 2.2 Free Tier Optimal Setup

```yaml
# cloud/gcp-free-tier-config.yml
services:
  # Always Free after trial ends:
  firestore:
    mode: Native
    location: us-central1
    quota: 1GB storage, 50K reads/day, 20K writes/day
  
  cloud_storage:
    bucket: meal-planner-images
    class: Standard
    quota: 5GB storage
  
  cloud_run:
    region: us-central1
    memory: 256Mi
    cpu: 1
    max_instances: 2
    quota: 2M requests/month
  
  # During $300 trial:
  cloud_sql:
    tier: db-f1-micro
    storage: 10GB
    backup: false  # Save costs
```

## 🔨 Step 3: Backend Setup

### 3.1 Initialize Node.js Backend

```bash
cd backend
npm init -y
```

### 3.2 Package.json Dependencies

```json
{
  "name": "meal-planner-backend",
  "version": "1.0.0",
  "scripts": {
    "dev": "nodemon src/index.js",
    "start": "node src/index.js",
    "test": "jest"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "dotenv": "^16.3.1",
    "firebase-admin": "^11.11.0",
    "@google-cloud/firestore": "^7.1.0",
    "@google-cloud/storage": "^7.7.0",
    "jsonwebtoken": "^9.0.2",
    "bcrypt": "^5.1.1",
    "express-validator": "^7.0.1",
    "helmet": "^7.1.0",
    "compression": "^1.7.4",
    "express-rate-limit": "^7.1.5"
  },
  "devDependencies": {
    "nodemon": "^3.0.2",
    "jest": "^29.7.0"
  }
}
```

### 3.3 Basic Server Setup

```javascript
// backend/src/index.js
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json());

// Routes
app.use('/api/auth', require('./api/auth'));
app.use('/api/recipes', require('./api/recipes'));
app.use('/api/meal-plans', require('./api/meal-plans'));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

### 3.4 Firestore Setup

```javascript
// backend/src/config/firebase.js
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');

// Download service account key from GCP Console
const serviceAccount = require('./serviceAccountKey.json');

initializeApp({
  credential: cert(serviceAccount),
  storageBucket: 'meal-planner-app-2024.appspot.com'
});

const db = getFirestore();
const storage = getStorage();

module.exports = { db, storage };
```

## 📱 Step 4: Frontend Setup (React Native)

### 4.1 Initialize React Native

```bash
cd frontend
npx react-native init MealPlanner
# Or use Expo for easier setup
npx create-expo-app MealPlanner --template blank
```

### 4.2 Essential Dependencies

```bash
npm install @react-navigation/native @react-navigation/stack
npm install axios react-query
npm install @react-native-async-storage/async-storage
npm install react-native-vector-icons
npm install react-native-paper
```

## 🐳 Step 5: Docker Setup

### 5.1 Backend Dockerfile

```dockerfile
# backend/Dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 8080
CMD ["node", "src/index.js"]
```

### 5.2 Docker Compose for Local Dev

```yaml
# docker-compose.yml
version: '3.8'
services:
  backend:
    build: ./backend
    ports:
      - "8080:8080"
    environment:
      - NODE_ENV=development
    volumes:
      - ./backend:/app
      - /app/node_modules
  
  firebase-emulator:
    image: andreysenov/firebase-tools
    ports:
      - "4000:4000"  # Emulator UI
      - "9099:9099"  # Auth
      - "8081:8080"  # Firestore
    command: firebase emulators:start --project meal-planner-app-2024
```

## 🚀 Step 6: CI/CD with Github Actions

### 6.1 CI Pipeline

```yaml
# .github/workflows/ci.yml
name: CI Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: |
          cd backend
          npm ci
          npm test

  build-docker:
    needs: test-backend
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Build Docker image
        run: docker build -t meal-planner-backend ./backend
```

### 6.2 Deploy to Cloud Run

```yaml
# .github/workflows/deploy.yml
name: Deploy to Cloud Run

on:
  push:
    branches: [main]

env:
  PROJECT_ID: meal-planner-app-2024
  SERVICE: meal-planner-api
  REGION: us-central1

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - uses: google-github-actions/auth@v1
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}
      
      - uses: google-github-actions/setup-gcloud@v1
      
      - name: Build and Push to GCR
        run: |
          gcloud builds submit \
            --tag gcr.io/$PROJECT_ID/$SERVICE \
            ./backend
      
      - name: Deploy to Cloud Run
        run: |
          gcloud run deploy $SERVICE \
            --image gcr.io/$PROJECT_ID/$SERVICE \
            --platform managed \
            --region $REGION \
            --allow-unauthenticated \
            --memory 256Mi \
            --max-instances 2
```

## 💰 Cost Optimization Tips

### Use Always Free Tier:
1. **Firestore**: Stay under 1GB and 50K reads/day
2. **Cloud Storage**: Keep under 5GB
3. **Cloud Run**: Under 2M requests/month
4. **Cloud Build**: 120 build-minutes/day free

### During $300 Trial:
- Use for development and testing
- Monitor spending daily in GCP Console
- Set billing alerts at $100, $200, $250

### Cost Saving Architecture:
```javascript
// Implement caching to reduce Firestore reads
const NodeCache = require('node-cache');
const cache = new NodeCache({ stdTTL: 600 }); // 10 minutes

// Cache recipes
async function getRecipe(id) {
  const cached = cache.get(`recipe_${id}`);
  if (cached) return cached;
  
  const doc = await db.collection('recipes').doc(id).get();
  const recipe = doc.data();
  cache.set(`recipe_${id}`, recipe);
  return recipe;
}
```

## 📊 Monitoring Setup

```bash
# Setup monitoring (Always Free: 50GB logs/month)
gcloud logging metrics create error-rate \
  --log-filter='severity>=ERROR' \
  --description="Error rate monitoring"

# Setup uptime checks
gcloud monitoring uptime-checks create meal-planner \
  --resource-type=gae-app \
  --display-name="Meal Planner Health Check"
```

## 🔐 Environment Variables

```bash
# backend/.env.example
NODE_ENV=development
PORT=8080
JWT_SECRET=your-secret-key-here
GCP_PROJECT_ID=meal-planner-app-2024
FIRESTORE_EMULATOR_HOST=localhost:8081
```

## 📱 Frontend API Service

```javascript
// frontend/src/services/api.js
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = __DEV__ 
  ? 'http://localhost:8080/api'
  : 'https://meal-planner-api-xxxxx.run.app/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
```

## 🎯 Next Steps Checklist

- [ ] Create Github repository
- [ ] Setup GCP project and enable APIs
- [ ] Download service account key
- [ ] Initialize backend with Firestore
- [ ] Create basic CRUD APIs
- [ ] Setup React Native frontend
- [ ] Configure Github Actions
- [ ] Deploy to Cloud Run
- [ ] Setup domain (optional)
- [ ] Add monitoring and alerts

## 📈 Scaling Strategy

When you exceed free tier:
1. Implement Redis caching (Memorystore)
2. Use Cloud CDN for static assets
3. Optimize Firestore queries
4. Consider Firebase Auth (50K MAU free)
5. Use Cloud Scheduler for batch jobs
