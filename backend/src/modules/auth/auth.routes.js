import { Router } from 'express';
import { registrationSchema } from './auth.validation.js';
import { DuplicateEmailError, registerUser } from './auth.service.js';

const router = Router();

router.post('/register', async (req, res) => {
  const result = registrationSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      errors: result.error.flatten(),
    });
  }

  try {
    const user = await registerUser(result.data);

    return res.status(201).json({
      success: true,
      user,
    });
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      return res.status(409).json({
        success: false,
        message: 'Email address is already registered',
      });
    }

    console.error('User registration failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
