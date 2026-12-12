import hashlib
import hmac
from typing import Protocol
from uuid import uuid4

import httpx

from app.modules.payments.domain import PaymentGatewayError


class PaymentGateway(Protocol):
    """Port abstracting Razorpay order creation and HMAC signature verification."""

    @property
    def mode(self) -> str:
        """Return 'live' when using Razorpay API or 'simulated' in local sandbox."""
        ...

    @property
    def key_id(self) -> str:
        """Public Razorpay Key ID sent to Checkout."""
        ...

    @property
    def currency(self) -> str:
        """ISO currency code (e.g. INR)."""
        ...

    def create_order(self, *, amount_minor: int, receipt: str) -> str:
        """Create an upstream Razorpay order and return its order ID."""
        ...

    def verify_checkout_signature(
        self,
        *,
        order_id: str,
        payment_id: str,
        signature: str,
    ) -> bool:
        """Verify Razorpay Checkout HMAC-SHA256 signature."""
        ...

    def verify_webhook_signature(self, *, raw_body: bytes, signature: str) -> bool:
        """Verify Razorpay Webhook X-Razorpay-Signature HMAC-SHA256."""
        ...


def _verify_hmac_sha256(*, secret: str, payload: bytes, expected_hex: str) -> bool:
    if not secret or not expected_hex:
        return False
    computed = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(computed, expected_hex)


class RazorpayGateway:
    """Live Razorpay REST API adapter using HTTP Basic Auth and HMAC-SHA256."""

    def __init__(
        self,
        *,
        key_id: str,
        key_secret: str,
        webhook_secret: str,
        currency: str = "INR",
        api_base_url: str = "https://api.razorpay.com/v1",
    ) -> None:
        self._key_id = key_id
        self._key_secret = key_secret
        self._webhook_secret = webhook_secret or key_secret
        self._currency = currency
        self._api_base_url = api_base_url.rstrip("/")

    @property
    def mode(self) -> str:
        return "live"

    @property
    def key_id(self) -> str:
        return self._key_id

    @property
    def currency(self) -> str:
        return self._currency

    def create_order(self, *, amount_minor: int, receipt: str) -> str:
        try:
            response = httpx.post(
                f"{self._api_base_url}/orders",
                auth=(self._key_id, self._key_secret),
                json={
                    "amount": amount_minor,
                    "currency": self._currency,
                    "receipt": receipt[:40],
                    "payment_capture": 1,
                },
                timeout=10.0,
            )
            response.raise_for_status()
            data = response.json()
            order_id = data.get("id")
            if not isinstance(order_id, str) or not order_id:
                raise PaymentGatewayError("Razorpay response missing order ID")
            return order_id
        except httpx.HTTPError as exc:
            raise PaymentGatewayError("Unable to create Razorpay order") from exc

    def verify_checkout_signature(
        self,
        *,
        order_id: str,
        payment_id: str,
        signature: str,
    ) -> bool:
        message = f"{order_id}|{payment_id}".encode()
        return _verify_hmac_sha256(
            secret=self._key_secret,
            payload=message,
            expected_hex=signature,
        )

    def verify_webhook_signature(self, *, raw_body: bytes, signature: str) -> bool:
        return _verify_hmac_sha256(
            secret=self._webhook_secret,
            payload=raw_body,
            expected_hex=signature,
        )


class SimulatedRazorpayGateway:
    """Local/test Razorpay sandbox adapter executing real HMAC-SHA256 verification."""

    def __init__(
        self,
        *,
        key_id: str = "rzp_test_local_sandbox",
        key_secret: str = "local_sandbox_razorpay_secret",
        webhook_secret: str = "local_sandbox_webhook_secret",
        currency: str = "INR",
    ) -> None:
        self._key_id = key_id
        self._key_secret = key_secret
        self._webhook_secret = webhook_secret
        self._currency = currency

    @property
    def mode(self) -> str:
        return "simulated"

    @property
    def key_id(self) -> str:
        return self._key_id

    @property
    def currency(self) -> str:
        return self._currency

    def create_order(self, *, amount_minor: int, receipt: str) -> str:
        _ = (amount_minor, receipt)
        return f"order_sim_{uuid4().hex[:16]}"

    def sign_checkout(self, *, order_id: str, payment_id: str) -> str:
        """Produce a valid HMAC-SHA256 signature for local sandbox checkout."""
        message = f"{order_id}|{payment_id}".encode()
        return hmac.new(self._key_secret.encode("utf-8"), message, hashlib.sha256).hexdigest()

    def verify_checkout_signature(
        self,
        *,
        order_id: str,
        payment_id: str,
        signature: str,
    ) -> bool:
        message = f"{order_id}|{payment_id}".encode()
        return _verify_hmac_sha256(
            secret=self._key_secret,
            payload=message,
            expected_hex=signature,
        )

    def verify_webhook_signature(self, *, raw_body: bytes, signature: str) -> bool:
        return _verify_hmac_sha256(
            secret=self._webhook_secret,
            payload=raw_body,
            expected_hex=signature,
        )
