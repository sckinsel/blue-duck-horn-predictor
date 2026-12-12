import Foundation

/// `Number.prototype.toFixed`, including half-away-from-zero rounding of the exact binary64 value.
enum JSNumberFormat {
    static func toFixed(_ value: Double, digits: Int) -> String {
        if value.isNaN { return "NaN" }
        if value == .infinity { return "Infinity" }
        if value == -.infinity { return "-Infinity" }

        let negative = value < 0
        let magnitude = abs(value)
        if magnitude == 0 {
            return digits == 0 ? "0" : "0." + String(repeating: "0", count: digits)
        }
        if magnitude >= 1e21 {
            return (negative ? "-" : "") + String(magnitude)
        }

        let (mantissa, power) = decompose(magnitude)
        var scaled = UIntBig(mantissa)
        if power >= 0 {
            scaled.shiftLeft(power)
            scaled = scaled.multipliedByPowerOfTen(digits)
        } else {
            scaled = scaled.multipliedByPowerOfTen(digits)
            let shift = -power
            let roundAwayFromZero = scaled.bit(shift - 1)
            scaled = scaled.shiftingRight(shift)
            if roundAwayFromZero {
                scaled.addOne()
            }
        }
        return format(scaled, digits: digits, negative: negative)
    }

    /// Up to three decimal places, with trailing zeros removed. Tape entries such as 42.125 stay exact.
    static func formatInches(_ value: Double) -> String {
        var text = toFixed(value, digits: 3)
        guard text.contains(".") else { return text }
        while text.last == "0" {
            text.removeLast()
        }
        if text.last == "." {
            text.removeLast()
        }
        return text
    }

    private static func format(_ scaled: UIntBig, digits: Int, negative: Bool) -> String {
        var digitsText = scaled.decimalString()
        let sign = negative ? "-" : ""
        if digits == 0 {
            return sign + digitsText
        }
        if digitsText.count <= digits {
            digitsText = String(repeating: "0", count: digits - digitsText.count + 1) + digitsText
        }
        let split = digitsText.index(digitsText.endIndex, offsetBy: -digits)
        return sign + digitsText[..<split] + "." + digitsText[split...]
    }

    /// `value = mantissa * 2^power`.
    private static func decompose(_ value: Double) -> (UInt64, Int) {
        let bits = value.bitPattern
        let exponent = Int((bits >> 52) & 0x7FF)
        let fraction = bits & 0x000F_FFFF_FFFF_FFFF
        if exponent == 0 {
            return (fraction, -1074)
        }
        let mantissa = fraction | 0x0010_0000_0000_0000
        let unbiased = exponent - 1023
        return (mantissa, unbiased - 52)
    }
}

/// Little-endian base-2^64 integer used only to round exact double values.
private struct UIntBig {
    private var limbs: [UInt64]

    init(_ value: UInt64) {
        limbs = value == 0 ? [] : [value]
    }

    private init(limbs: [UInt64]) {
        self.limbs = limbs
        normalize()
    }

    private var isZero: Bool { limbs.isEmpty }

    private mutating func normalize() {
        while limbs.last == 0 {
            limbs.removeLast()
        }
    }

    func bit(_ index: Int) -> Bool {
        guard index >= 0 else { return false }
        let limbIndex = index / 64
        guard limbIndex < limbs.count else { return false }
        return ((limbs[limbIndex] >> (index % 64)) & 1) == 1
    }

    mutating func multiply(by factor: UInt64) {
        if factor == 0 || isZero {
            limbs = []
            return
        }
        if factor == 1 { return }
        var carry: UInt64 = 0
        for index in limbs.indices {
            let (high, low) = limbs[index].multipliedFullWidth(by: factor)
            let (sum, overflow) = low.addingReportingOverflow(carry)
            limbs[index] = sum
            carry = high &+ (overflow ? 1 : 0)
        }
        if carry != 0 {
            limbs.append(carry)
        }
    }

    mutating func shiftLeft(_ bits: Int) {
        guard bits > 0, !isZero else { return }
        let limbShift = bits / 64
        let bitShift = bits % 64
        if bitShift == 0 {
            limbs = Array(repeating: 0, count: limbShift) + limbs
            return
        }
        var result = Array(repeating: UInt64(0), count: limbShift)
        var carry: UInt64 = 0
        for limb in limbs {
            let upper = limb >> (64 - bitShift)
            result.append((limb << bitShift) | carry)
            carry = upper
        }
        if carry != 0 {
            result.append(carry)
        }
        limbs = result
    }

    func shiftingRight(_ bits: Int) -> UIntBig {
        if bits <= 0 || isZero { return self }
        let limbShift = bits / 64
        if limbShift >= limbs.count { return UIntBig(0) }
        let bitShift = bits % 64
        if bitShift == 0 {
            return UIntBig(limbs: Array(limbs[limbShift...]))
        }
        var result: [UInt64] = []
        for index in limbShift..<limbs.count {
            var value = limbs[index] >> bitShift
            if index + 1 < limbs.count {
                value |= limbs[index + 1] << (64 - bitShift)
            }
            result.append(value)
        }
        return UIntBig(limbs: result)
    }

    mutating func addOne() {
        var index = 0
        while true {
            if index == limbs.count {
                limbs.append(1)
                return
            }
            if limbs[index] == UInt64.max {
                limbs[index] = 0
                index += 1
            } else {
                limbs[index] += 1
                return
            }
        }
    }

    func multipliedByPowerOfTen(_ digits: Int) -> UIntBig {
        var copy = self
        guard digits > 0 else { return copy }
        for _ in 0..<digits {
            copy.multiply(by: 5)
        }
        copy.shiftLeft(digits)
        return copy
    }

    func decimalString() -> String {
        if isZero { return "0" }
        var value = self
        var digits: [Int] = []
        while !value.isZero {
            var remainder: UInt64 = 0
            var quotients = [UInt64](repeating: 0, count: value.limbs.count)
            for index in stride(from: value.limbs.count - 1, through: 0, by: -1) {
                let (quotient, nextRemainder) = UInt64(10).dividingFullWidth((high: remainder, low: value.limbs[index]))
                quotients[index] = quotient
                remainder = nextRemainder
            }
            digits.append(Int(remainder))
            value = UIntBig(limbs: quotients)
        }
        return String(digits.reversed().map { Character(UnicodeScalar(48 + $0)!) })
    }
}
