import AuditLog from '../models/AuditLog.js';

export const logAction = async (action, performedBy, details = {}, ipAddress = null) => {
  try {
    await AuditLog.create({
      action,
      performedBy: performedBy?._id || performedBy,
      role: performedBy?.role,
      details,
      ipAddress,
    });
  } catch (error) {
    console.error('Audit log error:', error.message);
  }
};
