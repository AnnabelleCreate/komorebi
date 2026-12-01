import Foundation
import Observation

/// Holds one checkout from "How often" to "Confirmed".
/// Beta: payments run in test mode. Any details are accepted as long as the required fields are filled in, and no money moves.
@Observable
final class CheckoutModel {
    static let priceCents = 1800

    var plan: KitPlan = .once
    var address = ShippingAddress()
    var cardNumber = ""
    var expiry = ""
    var cvc = ""
    var cardName = ""
    var saveAddress = true

    var addressErrors: [String: String] = [:]
    var cardErrors: [String: String] = [:]
    var paymentFailure: String?
    var isPaying = false

    init(saved: ShippingAddress?) {
        if let saved { address = saved }
    }

    // MARK: Address

    static func blank(_ s: String) -> Bool { s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    /// Beta: the required fields only need something in them. Nothing is checked against real addresses.
    func validateAddress() -> Bool {
        var e: [String: String] = [:]
        let a = address
        if Self.blank(a.name) { e["name"] = "Add the name for the box." }
        if Self.blank(a.street) { e["street"] = "Add a street address." }
        if Self.blank(a.city) { e["city"] = "Add a city." }
        if Self.blank(a.state) { e["state"] = "Add a state." }
        if Self.blank(a.zip) { e["zip"] = "Add a ZIP code." }
        addressErrors = e
        if e.isEmpty {
            let st = a.state.trimmingCharacters(in: .whitespaces)
            address.state = st.count == 2 ? st.uppercased() : st
        }
        return e.isEmpty
    }

    // MARK: Card

    var cardDigits: String { cardNumber.filter(\.isNumber) }

    /// Formats as "4242 4242 4242 4242" while typing.
    func formatCardNumber() {
        let digits = String(cardDigits.prefix(19))
        var out = ""
        for (i, ch) in digits.enumerated() {
            if i > 0 && i % 4 == 0 { out.append(" ") }
            out.append(ch)
        }
        if out != cardNumber { cardNumber = out }
    }

    /// Formats as "MM/YY" while typing.
    func formatExpiry() {
        let digits = String(expiry.filter(\.isNumber).prefix(4))
        let out = digits.count > 2 ? "\(digits.prefix(2))/\(digits.dropFirst(2))" : digits
        if out != expiry { expiry = out }
    }

    var cardBrand: String {
        let d = cardDigits
        if d.hasPrefix("4") { return "Visa" }
        if let two = Int(d.prefix(2)), (51...55).contains(two) { return "Mastercard" }
        if let four = Int(d.prefix(4)), (2221...2720).contains(four) { return "Mastercard" }
        if d.hasPrefix("34") || d.hasPrefix("37") { return "American Express" }
        if d.hasPrefix("6011") || d.hasPrefix("65") { return "Discover" }
        return "Card"
    }

    /// Beta test mode: any card number, date and code are fine, as long as each field has something in it.
    func validateCard() -> Bool {
        var e: [String: String] = [:]
        if cardDigits.isEmpty { e["number"] = "Add a card number." }
        if expiry.filter(\.isNumber).isEmpty { e["expiry"] = "Add an expiry date." }
        if cvc.filter(\.isNumber).isEmpty { e["cvc"] = "Add the security code." }
        if Self.blank(cardName) { e["cardName"] = "Add the name on the card." }
        cardErrors = e
        return e.isEmpty
    }

    var paymentSummary: String { "\(cardBrand) ending \(String(cardDigits.suffix(4)))" }

    // MARK: Paying (test mode)

    /// Beta test mode: every card goes through and nothing is charged.
    func pay(completion: @escaping (KitOrder?) -> Void) {
        guard !isPaying else { return }
        paymentFailure = nil
        isPaying = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) {
            self.isPaying = false
            let order = KitOrder(
                number: "KM-\(Int.random(in: 20000...99999))",
                placedAt: Date(),
                plan: self.plan,
                isActive: self.plan == .monthly,
                address: self.address,
                paymentSummary: self.paymentSummary,
                totalCents: CheckoutModel.priceCents)
            completion(order)
        }
    }
}

extension Int {
    var dollars: String { String(format: "$%d.%02d", self / 100, self % 100) }
}
