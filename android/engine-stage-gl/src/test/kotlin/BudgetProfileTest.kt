package com.dvsstudio.studioforge.stage

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BudgetProfileTest {
    @Test fun oldDevicesGetBudget() {
        assertFalse(BudgetProfile.forSdk(28, lowRam = false).allowGroupFbo)
    }
    @Test fun newDevicesGetStandard() {
        assertTrue(BudgetProfile.forSdk(34, lowRam = false).allowGroupFbo)
    }
    @Test fun extrusionNeverAllowed() {
        assertFalse(BudgetProfile.STANDARD.allowExtrusionLook)
    }
}
