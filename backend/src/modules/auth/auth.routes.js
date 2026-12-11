import { Router } from 'express';
import { registrationSchema, loginSchema } from './auth.validation.js';
import {
  DuplicateEmailError,
  registerUser,
  loginUser,
} from './auth.service.js';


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

router.post('/login', async (req, res) => {
  const result = loginSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      errors: result.error.flatten(),
    });
  }

  try {
    const loginResult = await loginUser(result.data);
    if (!loginResult) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
}
    return res.status(200).json({
      success: true,
      token: loginResult.token,
      user: loginResult.user,
    });
  } catch (error) {
    console.error('User login failed:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
