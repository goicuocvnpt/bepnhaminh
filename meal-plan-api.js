// backend/src/api/meal-plans/index.js
const express = require('express');
const router = express.Router();
const { db } = require('../../config/firebase');
const auth = require('../../middleware/auth');
const { generateMealPlan } = require('../../services/mealPlanGenerator');

// Get user's meal plans
router.get('/', auth, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    let query = db.collection('mealPlans')
      .where('userId', '==', req.user.uid)
      .orderBy('startDate', 'desc');
    
    if (startDate) {
      query = query.where('startDate', '>=', startDate);
    }
    if (endDate) {
      query = query.where('endDate', '<=', endDate);
    }
    
    const snapshot = await query.limit(10).get();
    const mealPlans = [];
    
    snapshot.forEach(doc => {
      mealPlans.push({ id: doc.id, ...doc.data() });
    });
    
    res.json({
      success: true,
      data: mealPlans
    });
  } catch (error) {
    console.error('Error fetching meal plans:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch meal plans' 
    });
  }
});

// Generate smart meal plan
router.post('/generate', auth, async (req, res) => {
  try {
    const {
      numberOfDays = 7,
      mealsPerDay = 3,
      dietaryPreferences = [],
      allergies = [],
      budget,
      familySize = 4,
      excludeIngredients = []
    } = req.body;
    
    // Get user preferences
    const userDoc = await db.collection('users').doc(req.user.uid).get();
    const userPreferences = userDoc.data()?.preferences || {};
    
    // Generate meal plan based on preferences
    const mealPlan = await generateMealPlan({
      numberOfDays,
      mealsPerDay,
      dietaryPreferences: [...dietaryPreferences, ...(userPreferences.dietary || [])],
      allergies: [...allergies, ...(userPreferences.allergies || [])],
      budget,
      familySize,
      excludeIngredients,
      favoriteCategories: userPreferences.favoriteCategories || []
    });
    
    // Save to database
    const mealPlanData = {
      userId: req.user.uid,
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + numberOfDays * 24 * 60 * 60 * 1000).toISOString(),
      days: mealPlan,
      settings: {
        numberOfDays,
        mealsPerDay,
        dietaryPreferences,
        allergies,
        budget,
        familySize
      },
      createdAt: new Date().toISOString(),
      status: 'active'
    };
    
    const docRef = await db.collection('mealPlans').add(mealPlanData);
    
    res.json({
      success: true,
      data: { id: docRef.id, ...mealPlanData }
    });
  } catch (error) {
    console.error('Error generating meal plan:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to generate meal plan' 
    });
  }
});

// Update meal plan
router.put('/:id', auth, async (req, res) => {
  try {
    const { days } = req.body;
    
    const docRef = db.collection('mealPlans').doc(req.params.id);
    const doc = await docRef.get();
    
    if (!doc.exists) {
      return res.status(404).json({ 
        success: false, 
        error: 'Meal plan not found' 
      });
    }
    
    if (doc.data().userId !== req.user.uid) {
      return res.status(403).json({ 
        success: false, 
        error: 'Not authorized' 
      });
    }
    
    await docRef.update({
      days,
      updatedAt: new Date().toISOString()
    });
    
    res.json({
      success: true,
      message: 'Meal plan updated'
    });
  } catch (error) {
    console.error('Error updating meal plan:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to update meal plan' 
    });
  }
});

// Generate shopping list from meal plan
router.get('/:id/shopping-list', auth, async (req, res) => {
  try {
    const doc = await db.collection('mealPlans').doc(req.params.id).get();
    
    if (!doc.exists) {
      return res.status(404).json({ 
        success: false, 
        error: 'Meal plan not found' 
      });
    }
    
    const mealPlan = doc.data();
    if (mealPlan.userId !== req.user.uid) {
      return res.status(403).json({ 
        success: false, 
        error: 'Not authorized' 
      });
    }
    
    // Aggregate all ingredients from all meals
    const shoppingList = {};
    const categoryMap = {};
    
    for (const day of mealPlan.days) {
      for (const meal of day.meals) {
        // Fetch recipe details
        const recipeDoc = await db.collection('recipes').doc(meal.recipeId).get();
        if (recipeDoc.exists) {
          const recipe = recipeDoc.data();
          
          for (const ingredient of recipe.ingredients) {
            const key = ingredient.name.toLowerCase();
            
            if (shoppingList[key]) {
              // Combine quantities (simplified - in production, handle units properly)
              shoppingList[key].quantity += ingredient.quantity;
            } else {
              shoppingList[key] = {
                name: ingredient.name,
                quantity: ingredient.quantity,
                unit: ingredient.unit,
                category: ingredient.category || 'Other'
              };
              categoryMap[ingredient.category || 'Other'] = true;
            }
          }
        }
      }
    }
    
    // Group by category
    const organizedList = Object.keys(categoryMap).map(category => ({
      category,
      items: Object.values(shoppingList).filter(item => item.category === category)
    }));
    
    // Save shopping list
    const shoppingListData = {
      mealPlanId: req.params.id,
      userId: req.user.uid,
      items: organizedList,
      estimatedCost: calculateEstimatedCost(shoppingList),
      createdAt: new Date().toISOString(),
      completed: false
    };
    
    const listRef = await db.collection('shoppingLists').add(shoppingListData);
    
    res.json({
      success: true,
      data: { id: listRef.id, ...shoppingListData }
    });
  } catch (error) {
    console.error('Error generating shopping list:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to generate shopping list' 
    });
  }
});

// Helper function to estimate cost
function calculateEstimatedCost(shoppingList) {
  // Simple estimation - in production, integrate with pricing API
  const priceEstimates = {
    'rau': 15000,
    'thịt': 100000,
    'cá': 80000,
    'gia vị': 5000,
    'gạo': 20000,
    'trứng': 3000,
    'sữa': 25000
  };
  
  let total = 0;
  for (const item of Object.values(shoppingList)) {
    const category = item.category.toLowerCase();
    const basePrice = priceEstimates[category] || 20000;
    total += basePrice * (item.quantity || 1);
  }
  
  return Math.round(total);
}

// Meal plan generator service
// backend/src/services/mealPlanGenerator.js
async function generateMealPlan(options) {
  const {
    numberOfDays,
    mealsPerDay,
    dietaryPreferences,
    allergies,
    budget,
    familySize,
    excludeIngredients,
    favoriteCategories
  } = options;
  
  const mealPlan = [];
  const usedRecipes = new Set();
  
  for (let day = 0; day < numberOfDays; day++) {
    const dayPlan = {
      date: new Date(Date.now() + day * 24 * 60 * 60 * 1000).toISOString(),
      meals: []
    };
    
    for (let mealIndex = 0; mealIndex < mealsPerDay; mealIndex++) {
      const mealType = getMealType(mealIndex);
      
      // Query recipes based on criteria
      let query = db.collection('recipes')
        .where('mealType', 'array-contains', mealType);
      
      // Apply dietary preferences
      if (dietaryPreferences.length > 0) {
        query = query.where('tags', 'array-contains-any', dietaryPreferences);
      }
      
      // Get suitable recipes
      const snapshot = await query.limit(20).get();
      const recipes = [];
      
      snapshot.forEach(doc => {
        const recipe = { id: doc.id, ...doc.data() };
        
        // Filter out recipes with allergens
        const hasAllergen = allergies.some(allergen => 
          recipe.ingredients.some(ing => 
            ing.name.toLowerCase().includes(allergen.toLowerCase())
          )
        );
        
        // Filter out excluded ingredients
        const hasExcluded = excludeIngredients.some(excluded =>
          recipe.ingredients.some(ing =>
            ing.name.toLowerCase().includes(excluded.toLowerCase())
          )
        );
        
        // Avoid repetition
        if (!hasAllergen && !hasExcluded && !usedRecipes.has(doc.id)) {
          recipes.push(recipe);
        }
      });
      
      // Select recipe (prefer favorite categories)
      let selectedRecipe = null;
      
      if (favoriteCategories.length > 0) {
        selectedRecipe = recipes.find(r => 
          favoriteCategories.includes(r.category)
        );
      }
      
      if (!selectedRecipe && recipes.length > 0) {
        // Random selection with variety
        selectedRecipe = recipes[Math.floor(Math.random() * recipes.length)];
      }
      
      if (selectedRecipe) {
        dayPlan.meals.push({
          mealType,
          recipeId: selectedRecipe.id,
          recipeName: selectedRecipe.title,
          prepTime: selectedRecipe.prepTime,
          cookTime: selectedRecipe.cookTime,
          servings: familySize
        });
        
        usedRecipes.add(selectedRecipe.id);
      }
    }
    
    mealPlan.push(dayPlan);
  }
  
  return mealPlan;
}

function getMealType(index) {
  const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
  return mealTypes[index] || 'dinner';
}

module.exports = { generateMealPlan };

module.exports = router;
