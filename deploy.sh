#!/bin/bash

# deploy.sh - Complete deployment script for GCP

echo "🚀 Starting deployment to Google Cloud Platform..."

# Configuration
PROJECT_ID="meal-planner-app-2024"
REGION="us-central1"
SERVICE_NAME="meal-planner-api"
FRONTEND_BUCKET="meal-planner-frontend"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check prerequisites
echo "📋 Checking prerequisites..."

if ! command_exists gcloud; then
    echo -e "${RED}❌ gcloud CLI not found. Please install it first.${NC}"
    echo "Visit: https://cloud.google.com/sdk/docs/install"
    exit 1
fi

if ! command_exists docker; then
    echo -e "${RED}❌ Docker not found. Please install Docker first.${NC}"
    exit 1
fi

# Set project
echo "🔧 Setting up GCP project..."
gcloud config set project $PROJECT_ID

# Enable required APIs
echo "🔌 Enabling GCP APIs..."
gcloud services enable \
    run.googleapis.com \
    cloudbuild.googleapis.com \
    firestore.googleapis.com \
    storage.googleapis.com \
    secretmanager.googleapis.com

# Create Firestore database (if not exists)
echo "🗄️ Setting up Firestore..."
gcloud firestore databases create \
    --location=$REGION \
    --type=firestore-native \
    2>/dev/null || echo "Firestore already exists"

# Create Cloud Storage buckets
echo "📦 Creating storage buckets..."

# Bucket for images
gsutil mb -p $PROJECT_ID -l $REGION gs://${PROJECT_ID}-images 2>/dev/null || true
gsutil iam ch allUsers:objectViewer gs://${PROJECT_ID}-images

# Bucket for frontend hosting
gsutil mb -p $PROJECT_ID -l $REGION gs://$FRONTEND_BUCKET 2>/dev/null || true
gsutil web set -m index.html -e 404.html gs://$FRONTEND_BUCKET

# Build and deploy backend
echo "🏗️ Building backend Docker image..."
cd backend

# Create .env file from example if not exists
if [ ! -f .env ]; then
    cp .env.example .env
    echo -e "${YELLOW}⚠️  Please update .env file with your configuration${NC}"
fi

# Build Docker image
docker build -t gcr.io/$PROJECT_ID/$SERVICE_NAME .

# Push to Google Container Registry
echo "📤 Pushing to Container Registry..."
docker push gcr.io/$PROJECT_ID/$SERVICE_NAME

# Deploy to Cloud Run
echo "☁️ Deploying to Cloud Run..."
gcloud run deploy $SERVICE_NAME \
    --image gcr.io/$PROJECT_ID/$SERVICE_NAME \
    --platform managed \
    --region $REGION \
    --allow-unauthenticated \
    --set-env-vars NODE_ENV=production \
    --set-env-vars GCP_PROJECT_ID=$PROJECT_ID \
    --memory 256Mi \
    --max-instances 2 \
    --min-instances 0

# Get service URL
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME \
    --platform managed \
    --region $REGION \
    --format 'value(status.url)')

echo -e "${GREEN}✅ Backend deployed at: $SERVICE_URL${NC}"

# Setup Firestore indexes
echo "📑 Creating Firestore indexes..."
cat > firestore.indexes.json << 'EOF'
{
  "indexes": [
    {
      "collectionGroup": "recipes",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "category", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "recipes",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "userId", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "mealPlans",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "userId", "order": "ASCENDING" },
        { "fieldPath": "startDate", "order": "DESCENDING" }
      ]
    }
  ]
}
EOF

gcloud firestore indexes create --file=firestore.indexes.json

# Setup Firestore security rules
echo "🔒 Setting up Firestore security rules..."
cat > firestore.rules << 'EOF'
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users can only read/write their own data
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Recipes are public to read, authenticated users can write
    match /recipes/{recipeId} {
      allow read: if true;
      allow create: if request.auth != null;
      allow update, delete: if request.auth != null && 
        request.auth.uid == resource.data.userId;
    }
    
    // Meal plans are private to users
    match /mealPlans/{planId} {
      allow read, write: if request.auth != null && 
        request.auth.uid == resource.data.userId;
    }
    
    // Shopping lists are private to users
    match /shoppingLists/{listId} {
      allow read, write: if request.auth != null && 
        request.auth.uid == resource.data.userId;
    }
  }
}
EOF

gcloud firestore deploy --file=firestore.rules

# Create initial data seed
echo "🌱 Seeding initial data..."
cat > seed-data.js << 'EOF'
const admin = require('firebase-admin');

// Initialize admin SDK
admin.initializeApp({
  projectId: process.env.GCP_PROJECT_ID
});

const db = admin.firestore();

const vietnameseRecipes = [
  {
    title: "Phở Bò",
    category: "breakfast",
    mealType: ["breakfast", "lunch"],
    difficulty: "medium",
    prepTime: 30,
    cookTime: 180,
    servings: 4,
    ingredients: [
      { name: "Xương bò", quantity: 1, unit: "kg", category: "Thịt" },
      { name: "Bánh phở", quantity: 500, unit: "g", category: "Tinh bột" },
      { name: "Hành tây", quantity: 2, unit: "củ", category: "Rau" },
      { name: "Gừng", quantity: 50, unit: "g", category: "Gia vị" },
      { name: "Hoa hồi", quantity: 3, unit: "cái", category: "Gia vị" }
    ],
    instructions: [
      "Nướng hành tây và gừng cho thơm",
      "Ninh xương bò trong 3 tiếng",
      "Lọc nước dùng và nêm gia vị",
      "Trụng bánh phở",
      "Cho bánh phở vào tô, chan nước dùng"
    ],
    nutrition: {
      calories: 350,
      protein: 25,
      carbs: 45,
      fat: 8
    },
    tags: ["vietnamese", "soup", "traditional"]
  },
  {
    title: "Bún Chả",
    category: "lunch",
    mealType: ["lunch", "dinner"],
    difficulty: "easy",
    prepTime: 20,
    cookTime: 30,
    servings: 4,
    ingredients: [
      { name: "Thịt nạc vai", quantity: 500, unit: "g", category: "Thịt" },
      { name: "Bún tươi", quantity: 400, unit: "g", category: "Tinh bột" },
      { name: "Rau sống", quantity: 200, unit: "g", category: "Rau" },
      { name: "Nước mắm", quantity: 100, unit: "ml", category: "Gia vị" }
    ],
    instructions: [
      "Ướp thịt với gia vị",
      "Nướng thịt trên bếp than",
      "Pha nước mắm chua ngọt",
      "Trình bày bún, rau sống và thịt"
    ],
    nutrition: {
      calories: 420,
      protein: 30,
      carbs: 35,
      fat: 15
    },
    tags: ["vietnamese", "grilled", "noodles"]
  }
];

async function seedDatabase() {
  console.log('Seeding recipes...');
  
  for (const recipe of vietnameseRecipes) {
    await db.collection('recipes').add({
      ...recipe,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      views: 0,
      likes: 0,
      userId: 'system'
    });
  }
  
  console.log('✅ Database seeded successfully!');
}

seedDatabase().catch(console.error);
EOF

# Run seed script
cd backend && npm install firebase-admin && node ../seed-data.js

# Setup monitoring
echo "📊 Setting up monitoring..."
gcloud monitoring dashboards create --config-from-file=- << 'EOF'
{
  "displayName": "Meal Planner Dashboard",
  "dashboardFilters": [],
  "gridLayout": {
    "widgets": [
      {
        "title": "Request Count",
        "xyChart": {
          "dataSets": [{
            "timeSeriesQuery": {
              "timeSeriesFilter": {
                "filter": "metric.type=\"run.googleapis.com/request_count\" resource.type=\"cloud_run_revision\"",
                "aggregation": {
                  "alignmentPeriod": "60s",
                  "perSeriesAligner": "ALIGN_RATE"
                }
              }
            }
          }]
        }
      },
      {
        "title": "Request Latency",
        "xyChart": {
          "dataSets": [{
            "timeSeriesQuery": {
              "timeSeriesFilter": {
                "filter": "metric.type=\"run.googleapis.com/request_latencies\" resource.type=\"cloud_run_revision\"",
                "aggregation": {
                  "alignmentPeriod": "60s",
                  "perSeriesAligner": "ALIGN_DELTA"
                }
              }
            }
          }]
        }
      }
    ]
  }
}
EOF

# Create budget alert
echo "💰 Setting up budget alerts..."
gcloud billing budgets create \
    --billing-account=$(gcloud beta billing accounts list --format='value(name)' --limit=1) \
    --display-name="Meal Planner Budget" \
    --budget-amount=100 \
    --threshold-rule=percent=50 \
    --threshold-rule=percent=90 \
    --threshold-rule=percent=100

# Final summary
echo ""
echo "========================================="
echo -e "${GREEN}🎉 Deployment Complete!${NC}"
echo "========================================="
echo ""
echo "📱 Backend API: $SERVICE_URL"
echo "🗄️ Firestore: https://console.cloud.google.com/firestore/data?project=$PROJECT_ID"
echo "📊 Monitoring: https://console.cloud.google.com/monitoring?project=$PROJECT_ID"
echo ""
echo "📝 Next steps:"
echo "1. Update frontend API URL to: $SERVICE_URL"
echo "2. Configure authentication (Firebase Auth recommended)"
echo "3. Add custom domain (optional)"
echo "4. Setup CI/CD with GitHub Actions"
echo ""
echo -e "${YELLOW}💡 Free tier usage tips:${NC}"
echo "- Cloud Run: 2M requests/month free"
echo "- Firestore: 1GB storage, 50K reads/day free"
echo "- Cloud Storage: 5GB free"
echo "- Monitor usage at: https://console.cloud.google.com/billing"
