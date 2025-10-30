// backend/src/api/recipes/index.js
const express = require('express');
const router = express.Router();
const { db, storage } = require('../../config/firebase');
const { body, validationResult } = require('express-validator');
const auth = require('../../middleware/auth');

// Get all recipes with pagination
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20, category, difficulty } = req.query;
    const offset = (page - 1) * limit;
    
    let query = db.collection('recipes');
    
    if (category) {
      query = query.where('category', '==', category);
    }
    if (difficulty) {
      query = query.where('difficulty', '==', difficulty);
    }
    
    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .offset(offset)
      .get();
    
    const recipes = [];
    snapshot.forEach(doc => {
      recipes.push({ id: doc.id, ...doc.data() });
    });
    
    res.json({
      success: true,
      data: recipes,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: recipes.length
      }
    });
  } catch (error) {
    console.error('Error fetching recipes:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch recipes' 
    });
  }
});

// Get single recipe
router.get('/:id', async (req, res) => {
  try {
    const doc = await db.collection('recipes').doc(req.params.id).get();
    
    if (!doc.exists) {
      return res.status(404).json({ 
        success: false, 
        error: 'Recipe not found' 
      });
    }
    
    res.json({
      success: true,
      data: { id: doc.id, ...doc.data() }
    });
  } catch (error) {
    console.error('Error fetching recipe:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch recipe' 
    });
  }
});

// Create new recipe (protected route)
router.post('/', 
  auth,
  [
    body('title').notEmpty().trim(),
    body('ingredients').isArray().notEmpty(),
    body('instructions').isArray().notEmpty(),
    body('prepTime').isInt({ min: 1 }),
    body('cookTime').isInt({ min: 1 }),
    body('servings').isInt({ min: 1 }),
    body('category').notEmpty(),
    body('difficulty').isIn(['easy', 'medium', 'hard'])
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        success: false, 
        errors: errors.array() 
      });
    }
    
    try {
      const recipeData = {
        ...req.body,
        userId: req.user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        likes: 0,
        views: 0
      };
      
      const docRef = await db.collection('recipes').add(recipeData);
      
      res.status(201).json({
        success: true,
        data: { id: docRef.id, ...recipeData }
      });
    } catch (error) {
      console.error('Error creating recipe:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to create recipe' 
      });
    }
  }
);

// Update recipe
router.put('/:id', auth, async (req, res) => {
  try {
    const docRef = db.collection('recipes').doc(req.params.id);
    const doc = await docRef.get();
    
    if (!doc.exists) {
      return res.status(404).json({ 
        success: false, 
        error: 'Recipe not found' 
      });
    }
    
    // Check ownership
    if (doc.data().userId !== req.user.uid) {
      return res.status(403).json({ 
        success: false, 
        error: 'Not authorized' 
      });
    }
    
    const updateData = {
      ...req.body,
      updatedAt: new Date().toISOString()
    };
    
    await docRef.update(updateData);
    
    res.json({
      success: true,
      data: { id: doc.id, ...doc.data(), ...updateData }
    });
  } catch (error) {
    console.error('Error updating recipe:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to update recipe' 
    });
  }
});

// Delete recipe
router.delete('/:id', auth, async (req, res) => {
  try {
    const docRef = db.collection('recipes').doc(req.params.id);
    const doc = await docRef.get();
    
    if (!doc.exists) {
      return res.status(404).json({ 
        success: false, 
        error: 'Recipe not found' 
      });
    }
    
    // Check ownership
    if (doc.data().userId !== req.user.uid) {
      return res.status(403).json({ 
        success: false, 
        error: 'Not authorized' 
      });
    }
    
    await docRef.delete();
    
    res.json({
      success: true,
      message: 'Recipe deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting recipe:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to delete recipe' 
    });
  }
});

// Search recipes
router.get('/search', async (req, res) => {
  try {
    const { q, ingredients } = req.query;
    
    if (!q && !ingredients) {
      return res.status(400).json({ 
        success: false, 
        error: 'Search query required' 
      });
    }
    
    let recipes = [];
    
    if (q) {
      // Simple text search - in production, use Algolia or ElasticSearch
      const snapshot = await db.collection('recipes')
        .where('title', '>=', q)
        .where('title', '<=', q + '\uf8ff')
        .limit(20)
        .get();
      
      snapshot.forEach(doc => {
        recipes.push({ id: doc.id, ...doc.data() });
      });
    }
    
    if (ingredients) {
      // Search by ingredients
      const ingredientList = ingredients.split(',').map(i => i.trim());
      const snapshot = await db.collection('recipes')
        .where('ingredients', 'array-contains-any', ingredientList)
        .limit(20)
        .get();
      
      snapshot.forEach(doc => {
        recipes.push({ id: doc.id, ...doc.data() });
      });
    }
    
    res.json({
      success: true,
      data: recipes
    });
  } catch (error) {
    console.error('Error searching recipes:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Search failed' 
    });
  }
});

// Upload recipe image
router.post('/:id/image', auth, async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    
    if (!imageBase64) {
      return res.status(400).json({ 
        success: false, 
        error: 'Image data required' 
      });
    }
    
    const recipeId = req.params.id;
    const fileName = `recipes/${recipeId}/${Date.now()}.jpg`;
    const file = storage.bucket().file(fileName);
    
    // Convert base64 to buffer
    const buffer = Buffer.from(imageBase64, 'base64');
    
    // Upload to Cloud Storage
    await file.save(buffer, {
      metadata: {
        contentType: 'image/jpeg'
      },
      public: true
    });
    
    // Get public URL
    const publicUrl = `https://storage.googleapis.com/${storage.bucket().name}/${fileName}`;
    
    // Update recipe with image URL
    await db.collection('recipes').doc(recipeId).update({
      imageUrl: publicUrl,
      updatedAt: new Date().toISOString()
    });
    
    res.json({
      success: true,
      data: { imageUrl: publicUrl }
    });
  } catch (error) {
    console.error('Error uploading image:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to upload image' 
    });
  }
});

module.exports = router;
