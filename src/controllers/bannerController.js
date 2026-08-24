import { Banner } from '../models/Banner.js';
import { deleteImageByUrl } from '../utils/cloudinary.js';

export const getActiveBanners = async (req, res) => {
  try {
    const { position } = req.query;
    const banners = await Banner.findActive(position);
    res.json({ banners });
  } catch (error) {
    console.error('Get active banners error:', error);
    res.status(500).json({ error: 'Failed to fetch active banners' });
  }
};

export const getAllBanners = async (req, res) => {
  try {
    const { position } = req.query;
    const banners = await Banner.findAll(position);
    res.json({ banners });
  } catch (error) {
    console.error('Get all banners error:', error);
    res.status(500).json({ error: 'Failed to fetch banners' });
  }
};

export const createBanner = async (req, res) => {
  try {
    const { title, subtitle, image_url, link_url, link_type, cta_text, position, sort_order, is_active } = req.body;

    if (!title) {
      return res.status(400).json({ error: 'Banner title is required' });
    }

    const banner = await Banner.create({
      title,
      subtitle,
      image_url,
      link_url,
      link_type,
      cta_text,
      position,
      sort_order: Number(sort_order) || 0,
      is_active: is_active ?? true,
    });

    res.status(201).json({ banner });
  } catch (error) {
    console.error('Create banner error:', error);
    res.status(500).json({ error: 'Failed to create banner' });
  }
};

export const updateBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await Banner.findById(id);

    if (!existing) {
      return res.status(404).json({ error: 'Banner not found' });
    }

    // If image changed and old image exists on Cloudinary, clean it up
    if (req.body.image_url && existing.image_url && req.body.image_url !== existing.image_url) {
      try {
        await deleteImageByUrl(existing.image_url);
      } catch (err) {
        console.warn('Could not delete old banner image from Cloudinary:', err.message);
      }
    }

    const updated = await Banner.update(id, req.body);
    res.json({ banner: updated });
  } catch (error) {
    console.error('Update banner error:', error);
    res.status(500).json({ error: 'Failed to update banner' });
  }
};

export const deleteBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await Banner.findById(id);

    if (!existing) {
      return res.status(404).json({ error: 'Banner not found' });
    }

    if (existing.image_url) {
      try {
        await deleteImageByUrl(existing.image_url);
      } catch (err) {
        console.warn('Could not delete banner image from Cloudinary:', err.message);
      }
    }

    await Banner.delete(id);
    res.json({ message: 'Banner deleted successfully' });
  } catch (error) {
    console.error('Delete banner error:', error);
    res.status(500).json({ error: 'Failed to delete banner' });
  }
};

export const toggleBannerActive = async (req, res) => {
  try {
    const { id } = req.params;
    const banner = await Banner.toggleActive(id);
    if (!banner) {
      return res.status(404).json({ error: 'Banner not found' });
    }
    res.json({ banner });
  } catch (error) {
    console.error('Toggle banner active error:', error);
    res.status(500).json({ error: 'Failed to toggle banner status' });
  }
};

export const reorderBanners = async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'Items array is required' });
    }
    await Banner.reorder(items);
    res.json({ message: 'Banners reordered successfully' });
  } catch (error) {
    console.error('Reorder banners error:', error);
    res.status(500).json({ error: 'Failed to reorder banners' });
  }
};
