// Role-based access control — the single server-side source of truth.
// The frontend mirrors this for UI affordances, but the server ENFORCES it.

export const ROLES = ['WSE', 'SR_WSE', 'OB_APPROVER', 'ASST_MGR_CENTRAL', 'SR_MGR', 'ADMIN', 'SYSADMIN']

// which roles may perform each action
export const PERMISSIONS = {
  orderCreate:   ['WSE', 'SR_WSE', 'OB_APPROVER', 'ADMIN'],                         // create a new order/style
  obPrepare:     ['WSE', 'SR_WSE', 'OB_APPROVER', 'ADMIN'],                         // add/edit operations, build the OB (ADMIN: SMV editor)
  sampleManage:  ['WSE', 'SR_WSE', 'OB_APPROVER'],                                  // upload / manage sample photos
  sampleDecide:  ['WSE', 'SR_WSE', 'ASST_MGR_CENTRAL', 'ADMIN'],     // approve/reject the sample
  obApprove:     ['OB_APPROVER', 'ASST_MGR_CENTRAL', 'ADMIN'],       // OB_APPROVER = Order Details + Picture + OB + OB Approval
  obReject:      ['OB_APPROVER', 'ASST_MGR_CENTRAL', 'ADMIN'],
  layoutVerify:  ['SR_WSE', 'SR_MGR', 'ASST_MGR_CENTRAL', 'ADMIN'],  // Sr. WSE = WSE work + layout verification
  changeRequest: ['WSE', 'SR_WSE'],
  changeDecide:  ['ASST_MGR_CENTRAL', 'ADMIN'],
  operatorManage:['WSE', 'SR_WSE', 'ADMIN'],                        // upload / maintain the operator list
  systemAdmin:   ['SYSADMIN', 'ADMIN'],                   // view server / DB / system health
  userManage:    ['SYSADMIN', 'ADMIN'],                   // create / edit / delete user accounts
}

// presentation metadata (so the frontend need not hardcode it)
export const ROLE_META = {
  WSE:               { label: 'Work Study Executive', color: '#2563eb' },
  SR_WSE:            { label: 'Sr. Work Study Exec',   color: '#0891b2' },
  OB_APPROVER:       { label: 'OB Approver',           color: '#9333ea' },
  ASST_MGR_CENTRAL:  { label: 'Asst. Mgr. (Central)', color: '#7c3aed' },
  SR_MGR:            { label: 'Sr. Exec. / Mgr.',      color: '#16a34a' },
  ADMIN:             { label: 'Super Admin',           color: '#dc2626' },
  SYSADMIN:          { label: 'System Administrator',  color: '#7c3aed' },
}

export const can = (action, role) => (PERMISSIONS[action] || []).includes(role)
