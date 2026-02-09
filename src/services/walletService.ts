/**
 * WALLET SERVICE (ThirdWeb Powered)
 * 
 * Handles decentralized connectivity and execution.
 * Integrates MetaMask, Coinbase Wallet, and Smart Wallets via ThirdWeb.
 */

import { ThirdwebSDK } from "@thirdweb-dev/sdk";
import { ethers } from "ethers";

export interface WalletStatus {
    connected: boolean;
    address?: string;
    chainId?: number;
    balance?: string;
}

class WalletService {
    private sdk: ThirdwebSDK | null = null;
    private provider: ethers.providers.Web3Provider | null = null;

    /**
     * Initialize the SDK with a specific network
     */
    public async initialize(network: string = "ethereum") {
        // In a browser environment, we usually initialize from the connected signer
        console.log(`[WalletService] Initializing for ${network}...`);
    }

    /**
     * Execute an on-chain trade via DEX or custom contract
     * @param targetAddress The contract or DEX aggregator address
     * @param amount The amount to swap/trade
     * @param data The transaction data (calldata)
     */
    public async executeTrade(targetAddress: string, amount: string, data: string): Promise<string> {
        if (!this.provider) throw new Error("Wallet not connected");

        const signer = this.provider.getSigner();
        const tx = await signer.sendTransaction({
            to: targetAddress,
            value: ethers.utils.parseEther(amount),
            data: data
        });

        console.log(`[WalletService] Trade executed: ${tx.hash}`);
        return tx.hash;
    }

    /**
     * Connect to the browser provider (MetaMask/Coinbase)
     */
    public async connectBrowserWallet(): Promise<WalletStatus> {
        if (!(window as any).ethereum) {
            throw new Error("No Web3 provider found. Please install MetaMask or use Coinbase Wallet.");
        }

        this.provider = new ethers.providers.Web3Provider((window as any).ethereum);
        await this.provider.send("eth_requestAccounts", []);

        const signer = this.provider.getSigner();
        const address = await signer.getAddress();
        const network = await this.provider.getNetwork();
        const balance = await signer.getBalance();

        console.log(`[WalletService] Connected to ${address}`);

        return {
            connected: true,
            address,
            chainId: network.chainId,
            balance: ethers.utils.formatEther(balance)
        };
    }

    public getSDK(): ThirdwebSDK | null {
        return this.sdk;
    }
}

export const walletService = new WalletService();
