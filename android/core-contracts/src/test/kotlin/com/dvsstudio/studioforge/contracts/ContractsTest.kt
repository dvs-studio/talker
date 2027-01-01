package com.dvsstudio.studioforge.contracts

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ContractsTest {
    @Test fun gplLicenceIsBlocked() {
        assertFalse(LicenseEntry("x", "GPL-3.0", LicenseTier.TIER1_PERMISSIVE).isAllowedInBinary())
    }
    @Test fun mitIsAllowed() {
        assertTrue(LicenseEntry("x", "MIT", LicenseTier.TIER1_PERMISSIVE).isAllowedInBinary())
    }
    @Test fun imageLayerIsTheOnlyPlainLayerImplemented() {
        assertTrue(LayerType.IMAGE.implemented)
        assertFalse(LayerType.CARD_STAGE_25D.implemented)
    }
}
